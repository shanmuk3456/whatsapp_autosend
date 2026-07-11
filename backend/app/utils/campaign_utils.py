import asyncio
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from app.models.campaign import Campaign
from app.models.campaign_recipient import CampaignRecipient
from app.models.reminder_history import ReminderHistory
from app.models.queue import Queue
from app.models.logs import Logs
from app.models.settings import GoogleSheetConfiguration, SystemSettings
from app.models.files import ExcelFiles, VoiceFiles
from app.services.sheet_processor import SheetProcessor
from app.services.excel_processor import ExcelProcessor
from app.services.queue_generator import parse_balance
from app.utils.worker_tracker import WorkerTracker

# Global Lock to ensure scheduler cycle runs sequentially
scheduler_lock = asyncio.Lock()

def update_campaign_stats(db: Session, campaign_id: int):
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if not campaign:
        return
        
    # Count stats based on CampaignRecipient workflow states
    total_recipients = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == campaign_id).count()
    pending_recipients = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == campaign_id, CampaignRecipient.status.in_(["Pending", "Waiting", "Dispatching"])).count()
    completed_recipients = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == campaign_id, CampaignRecipient.status == "Paid").count()
    failed_recipients = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == campaign_id, CampaignRecipient.status == "Failed").count()
    
    campaign.total_panchayats = total_recipients
    campaign.pending_panchayats = pending_recipients
    campaign.completed_panchayats = completed_recipients
    campaign.failed_panchayats = failed_recipients
    
    # Success rate (Paid / Total)
    if total_recipients > 0:
        campaign.success_rate = round((completed_recipients / total_recipients) * 100.0, 1)
    else:
        campaign.success_rate = 0.0
        
    # Health status check
    if campaign.status == "Paused":
        campaign.campaign_health = "Paused"
    elif campaign.status == "Completed":
        campaign.campaign_health = "Completed"
    else:
        # Check worker activity status
        worker_status = WorkerTracker.get_status()
        if worker_status == "disconnected":
            campaign.campaign_health = "Worker Offline"
        else:
            campaign.campaign_health = "Healthy"
            
    # Average completion time in seconds (for Paid recipients)
    # Time from execution_time of first reminder to completion_time of the latest successful reminder
    histories = db.query(ReminderHistory).filter(
        ReminderHistory.campaign_id == campaign_id,
        ReminderHistory.status == "sent",
        ReminderHistory.completion_time != None
    ).all()
    
    total_time = 0.0
    count_time = 0
    for h in histories:
        if h.completion_time and h.execution_time:
            diff = (h.completion_time - h.execution_time).total_seconds()
            if diff > 0:
                total_time += diff
                count_time += 1
                
    if count_time > 0:
        campaign.average_completion_time = round(total_time / count_time, 1)
    else:
        campaign.average_completion_time = 0.0
        
    db.commit()

async def execute_campaign_scheduler_cycle(campaign_id: int, db: Session):
    """
    Executes a single transactional scheduler cycle for the specified campaign.
    Protected by a global lock to prevent race conditions.
    """
    async with scheduler_lock:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
        if not campaign:
            print(f"Campaign with ID {campaign_id} not found.")
            return
            
        # Ignore campaigns that are in completed, paused, or cancelled states
        if campaign.status in ["Paused", "Completed", "Cancelled"]:
            # Update health state
            campaign.campaign_health = campaign.status
            db.commit()
            return
            
        # Set transient status and scheduler timestamp
        original_status = campaign.status
        campaign.status = "CheckingPayments"
        campaign.campaign_health = "Scheduler Running"
        campaign.last_scheduler_run = datetime.utcnow()
        db.commit()
        
        # Load configurations
        sheet_config = db.query(GoogleSheetConfiguration).filter(GoogleSheetConfiguration.id == campaign.google_sheet_config_id).first()
        if not sheet_config:
            sheet_config = db.query(GoogleSheetConfiguration).first()
            
        active_excel = db.query(ExcelFiles).filter(ExcelFiles.id == campaign.excel_file_id).first()
        if not active_excel:
            active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
            
        active_voice = db.query(VoiceFiles).filter(VoiceFiles.id == campaign.voice_file_id).first()
        if not active_voice:
            active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
            
        if not sheet_config or not active_excel or not active_voice:
            campaign.status = original_status
            campaign.campaign_health = "Worker Offline" if WorkerTracker.get_status() == "disconnected" else "Healthy"
            db.commit()
            return

        import os
        # 1. Verify Excel file exists on disk
        if active_excel and not os.path.exists(active_excel.filepath):
            abs_path = os.path.abspath(active_excel.filepath)
            campaign.status = "Failed"
            campaign.campaign_health = "Missing Excel File"
            log = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="failed",
                event_type="Auto Scheduler",
                details=f"Campaign failed: Active Excel file is missing at path: {abs_path}. Please upload the file again.",
                campaign_id=campaign.id
            )
            db.add(log)
            db.commit()
            raise FileNotFoundError(f"Active Excel file is missing at path: {abs_path}. Please upload the file again.")
            
        # 2. Verify Voice file exists on disk
        if active_voice and not os.path.exists(active_voice.filepath):
            abs_path = os.path.abspath(active_voice.filepath)
            campaign.status = "Failed"
            campaign.campaign_health = "Missing Voice File"
            log = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="failed",
                event_type="Auto Scheduler",
                details=f"Campaign failed: Active Voice file is missing at path: {abs_path}. Please upload the file again.",
                campaign_id=campaign.id
            )
            db.add(log)
            db.commit()
            raise FileNotFoundError(f"Active Voice file is missing at path: {abs_path}. Please upload the file again.")

        # 1. Fetch latest Google Sheet (Payment check)
        try:
            candidates = await SheetProcessor.fetch_and_parse(sheet_config.spreadsheet_url, sheet_config.sheet_name)
            sheet_config.status = "connected"
            sheet_config.last_checked = datetime.utcnow()
            campaign.last_sheet_sync = datetime.utcnow()
            db.commit()
        except Exception as e:
            print(f"Scheduler sheet download failure for campaign {campaign.campaign_name}: {e}")
            sheet_config.status = "disconnected"
            campaign.status = original_status
            campaign.campaign_health = "Google Sheet Error"
            db.commit()
            return

        # Load contacts directory
        try:
            excel_index, _, _ = ExcelProcessor.load_contacts_index(active_excel.filepath)
        except Exception as e:
            print(f"Scheduler contacts index load failure: {e}")
            campaign.status = original_status
            db.commit()
            return

        # 2. Process Candidates & Payment Detection Check
        # Wrap everything in a single transactional block
        try:
            all_gp_names = []
            
            for item in candidates:
                gp_name = item["panchayat_name"]
                balance_str = item["balance_amount"]
                source_row = item["source_row"]
                all_gp_names.append(gp_name)
                
                balance = parse_balance(balance_str)
                
                # Fetch or create CampaignRecipient row
                recipient = db.query(CampaignRecipient).filter(
                    CampaignRecipient.campaign_id == campaign.id,
                    CampaignRecipient.recipient_name == gp_name
                ).first()
                
                if not recipient:
                    normalized_gp = ExcelProcessor.normalize_panchayat_name(gp_name)
                    phone = excel_index.get(normalized_gp) or "Unknown"
                    recipient = CampaignRecipient(
                        campaign_id=campaign.id,
                        recipient_name=gp_name,
                        phone_number=phone,
                        status="Pending",
                        last_reminder_number=0
                    )
                    db.add(recipient)
                    db.flush() # populate ID
                
                # Payment Detection Check
                if balance is not None and balance == 0.0:
                    if recipient.status not in ["Paid", "Cancelled"]:
                        recipient.status = "Paid"
                        recipient.updated_at = datetime.utcnow()
                        
                        # Cancel future/pending Queue entries for this Panchayat
                        db.query(Queue).filter(
                            Queue.campaign_id == campaign.id,
                            Queue.name == gp_name,
                            Queue.status == "pending"
                        ).delete()
                        
                        # Update pending ReminderHistory entries to skipped
                        db.query(ReminderHistory).filter(
                            ReminderHistory.campaign_id == campaign.id,
                            ReminderHistory.recipient_name == gp_name,
                            ReminderHistory.status == "Pending"
                        ).update({
                            ReminderHistory.status: "skipped",
                            ReminderHistory.completion_time: datetime.utcnow(),
                            ReminderHistory.worker_result: "Payment detected"
                        })
                        
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number="Internal",
                            status="info",
                            event_type="Auto Scheduler",
                            details=f"Payment Detected: GP {gp_name} paid cess. Cancelled pending dispatches.",
                            campaign_id=campaign.id
                        )
                        db.add(log)
            db.commit()
        except Exception as e:
            db.rollback()
            print(f"Scheduler failed candidate transaction: {e}")
            campaign.status = original_status
            db.commit()
            return

        # 3. Campaign Reminder Generation Cycle
        campaign.status = "GeneratingQueue"
        db.commit()
        
        try:
            # Query recipients eligible for a reminder in this campaign
            # Eligible if in status Pending or Waiting, has not exceeded max, and interval has passed
            now = datetime.utcnow()
            recipients = db.query(CampaignRecipient).filter(
                CampaignRecipient.campaign_id == campaign.id,
                CampaignRecipient.status.in_(["Pending", "Waiting"]),
                CampaignRecipient.last_reminder_number < campaign.max_reminders
            ).all()

            for rec in recipients:
                # Check reminder interval duration constraint
                if rec.last_reminder_time:
                    elapsed = now - rec.last_reminder_time
                    if elapsed < timedelta(hours=campaign.reminder_interval_value):
                        continue # Interval not reached
                
                # Verify no duplicate active queue task already exists
                active_exists = db.query(Queue).filter(
                    Queue.campaign_id == campaign.id,
                    Queue.name == rec.recipient_name,
                    Queue.status.in_(["pending", "processing"])
                ).count() > 0
                
                if active_exists:
                    continue # Already queued or active
                    
                if rec.phone_number == "Unknown" or not ExcelProcessor.validate_phone(rec.phone_number):
                    continue # Invalid number
                
                # Single transaction wrapping Queue creation, ReminderHistory creation, and CampaignRecipient updates
                try:
                    new_number = rec.last_reminder_number + 1
                    
                    # 1. Create Queue Entry
                    # Find sheet row number if possible
                    matching_row = next((item for item in candidates if item["panchayat_name"] == rec.recipient_name), None)
                    source_row = matching_row["source_row"] if matching_row else 1
                    
                    new_job = Queue(
                        name=rec.recipient_name,
                        phone=rec.phone_number,
                        status="pending",
                        source_row=source_row,
                        sheet_name=sheet_config.sheet_name,
                        voice_file_id=active_voice.id,
                        excel_file_id=active_excel.id,
                        reminder_count=new_number,
                        last_reminder_sent=now,
                        next_reminder_time=now + timedelta(hours=campaign.reminder_interval_value),
                        campaign_id=campaign.id,
                        campaign_status="active",
                        payment_status="pending",
                        max_reminder_count=campaign.max_reminders,
                        reminder_interval=campaign.reminder_interval_value
                    )
                    db.add(new_job)
                    db.flush() # populate ID
                    
                    # 2. Create Reminder History
                    history_item = ReminderHistory(
                        campaign_id=campaign.id,
                        recipient_id=rec.id,
                        queue_id=new_job.id,
                        recipient_name=rec.recipient_name,
                        phone_number=rec.phone_number,
                        reminder_number=new_number,
                        execution_time=now,
                        status="Pending"
                    )
                    db.add(history_item)
                    
                    # 3. Update CampaignRecipient Status to Dispatching
                    rec.status = "Dispatching"
                    rec.last_reminder_number = new_number
                    rec.last_reminder_time = now
                    rec.next_reminder_time = now + timedelta(hours=campaign.reminder_interval_value)
                    
                    # Log event
                    log = Logs(
                        recipient_name=rec.recipient_name,
                        phone_number=rec.phone_number,
                        status="info",
                        event_type="Auto Scheduler",
                        details=f"Reminder Generated: GP {rec.recipient_name} - Reminder #{new_number} queued.",
                        campaign_id=campaign.id
                    )
                    db.add(log)
                    db.commit()
                except Exception as ex:
                    db.rollback()
                    print(f"Transaction failed generating reminder for {rec.recipient_name}: {ex}")

        except Exception as e:
            print(f"Error checking and generating reminders: {e}")

        # 4. State Transitions Post-Execution & Campaign Completion Check
        try:
            # Check if there are active Queue tasks remaining
            has_active_tasks = db.query(Queue).filter(
                Queue.campaign_id == campaign.id,
                Queue.status.in_(["pending", "processing"])
            ).count() > 0
            
            # Check if any recipients are still in progress
            # Completed means either Paid, or reached Max Reminders
            total_active_recipients = db.query(CampaignRecipient).filter(
                CampaignRecipient.campaign_id == campaign.id,
                CampaignRecipient.status.in_(["Pending", "Waiting", "Dispatching"])
            ).all()
            
            for r in total_active_recipients:
                if r.last_reminder_number >= campaign.max_reminders and r.status != "Paid":
                    # Mark Panchayat Failed if max reminders reached without payment
                    r.status = "Failed"
                    r.updated_at = datetime.utcnow()
                    
                    # Log failure
                    log = Logs(
                        recipient_name=r.recipient_name,
                        phone_number=r.phone_number,
                        status="warning",
                        event_type="Auto Scheduler",
                        details=f"Failed: Panchayat reached maximum {campaign.max_reminders} reminders without payment.",
                        campaign_id=campaign.id
                    )
                    db.add(log)
            db.commit()
            
            # Recheck active count
            active_recipients_count = db.query(CampaignRecipient).filter(
                CampaignRecipient.campaign_id == campaign.id,
                CampaignRecipient.status.in_(["Pending", "Waiting", "Dispatching"])
            ).count()
            
            if active_recipients_count == 0:
                campaign.status = "Completed"
                campaign.completed_at = datetime.utcnow()
                campaign.campaign_health = "Completed"
                
                log = Logs(
                    recipient_name="System",
                    phone_number="Internal",
                    status="info",
                    event_type="Auto Scheduler",
                    details=f"Campaign Completed: {campaign.campaign_name} has completed execution.",
                    campaign_id=campaign.id
                )
                db.add(log)
            else:
                if has_active_tasks:
                    campaign.status = "Dispatching"
                else:
                    campaign.status = "Waiting"
                    
            campaign.last_successful_scheduler_run = datetime.utcnow()
            db.commit()
        except Exception as e:
            print(f"Error finalizing scheduler state transitions: {e}")
            campaign.status = original_status
            db.commit()

        # Recalculate statistics inside database
        update_campaign_stats(db, campaign.id)
