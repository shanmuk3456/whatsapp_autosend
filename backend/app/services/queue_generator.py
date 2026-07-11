import datetime
from typing import Optional
from sqlalchemy.orm import Session
from app.models.settings import GoogleSheetConfiguration, SystemSettings
from app.models.files import ExcelFiles, VoiceFiles
from app.models.queue import Queue
from app.models.logs import Logs
from app.models.history import QueueGenerationHistory
from app.services.sheet_processor import SheetProcessor
from app.services.excel_processor import ExcelProcessor

def parse_balance(val: str) -> Optional[float]:
    if not val:
        return None
    val_clean = val.strip().replace(",", "")
    if val_clean in ["-", "", "null", "none", "nan", "NULL"]:
        return None
    try:
        return float(val_clean)
    except ValueError:
        return None

class QueueGenerator:
    @staticmethod
    async def generate(db: Session, trigger_type: str = "manual", campaign_id: Optional[int] = None) -> dict:
        """
        Coordinates the in-memory queue generation pipeline for Government Library Cess reminders:
        Google Sheet -> Temporary Candidate List -> Validation -> Name Normalization -> Secretary Lookup -> Queue Creation
        """
        start_time = datetime.datetime.utcnow()
        event_type = "Manual Queue" if trigger_type == "manual" else "Cron Job"
        
        # Log: Queue Generation Started
        log_start = Logs(
            recipient_name="System",
            phone_number="Internal",
            status="info",
            event_type=event_type,
            details="Queue generation started",
            campaign_id=campaign_id
        )
        db.add(log_start)
        db.commit()
        
        # Load active configurations
        sheet_config = db.query(GoogleSheetConfiguration).first()
        if not sheet_config:
            raise ValueError("No Google Sheet configuration found. Configure the Sheet URL first.")
            
        active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
        if not active_excel:
            raise ValueError("No active Excel contact directory found. Please upload Panchayat Secretary directory first.")
            
        active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
        if not active_voice:
            raise ValueError("No active Voice Broadcast audio file found. Please upload an MP3 file.")

        import os
        # Verify active Excel file exists on disk
        if active_excel and not os.path.exists(active_excel.filepath):
            abs_path = os.path.abspath(active_excel.filepath)
            log_fail = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="failed",
                event_type=event_type,
                details=f"Queue generation failed: Active Excel file is missing at path: {abs_path}. Please upload the file again.",
                campaign_id=campaign_id
            )
            db.add(log_fail)
            db.commit()
            raise ValueError(f"Active Excel file is missing at path: {abs_path}. Please upload the file again.")
            
        # Verify active Voice file exists on disk
        if active_voice and not os.path.exists(active_voice.filepath):
            abs_path = os.path.abspath(active_voice.filepath)
            log_fail = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="failed",
                event_type=event_type,
                details=f"Queue generation failed: Active Voice file is missing at path: {abs_path}. Please upload the file again.",
                campaign_id=campaign_id
            )
            db.add(log_fail)
            db.commit()
            raise ValueError(f"Active Voice file is missing at path: {abs_path}. Please upload the file again.")

        # Step 1: Fetch Google Sheet and get in-memory candidate rows
        try:
            candidates = await SheetProcessor.fetch_and_parse(sheet_config.spreadsheet_url, sheet_config.sheet_name)
            
            # Log: Google Sheet Downloaded & Parsed
            log_download = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="info",
                event_type=event_type,
                details="Google Sheet downloaded",
                campaign_id=campaign_id
            )
            db.add(log_download)
            
            log_parsed = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="info",
                event_type=event_type,
                details="Google Sheet parsed",
                campaign_id=campaign_id
            )
            db.add(log_parsed)
            
            # Log detected columns from first candidate metadata
            if candidates:
                log_gp_col = Logs(
                    recipient_name="System",
                    phone_number="Internal",
                    status="info",
                    event_type=event_type,
                    details=f"Detected Gram Panchayat column: '{candidates[0]['gp_col_name']}'",
                    campaign_id=campaign_id
                )
                db.add(log_gp_col)
                
                log_bal_col = Logs(
                    recipient_name="System",
                    phone_number="Internal",
                    status="info",
                    event_type=event_type,
                    details=f"Detected Balance column: '{candidates[0]['bal_col_name']}'",
                    campaign_id=campaign_id
                )
                db.add(log_bal_col)
                
            db.commit()
        except Exception as e:
            # Update sheet status to disconnected
            sheet_config.status = "disconnected"
            db.commit()
            
            # Log error
            log_entry = Logs(
                recipient_name="System Sheet Parser",
                phone_number="Internal",
                status="failed",
                event_type=event_type,
                details=f"Failed to fetch sheet content: {str(e)}",
                campaign_id=campaign_id
            )
            db.add(log_entry)
            
            # Add failed history run
            history = QueueGenerationHistory(
                started_at=start_time,
                completed_at=datetime.datetime.utcnow(),
                generated_tasks=0,
                failed_tasks=0,
                trigger_type=trigger_type,
                status="failed",
                campaign_id=campaign_id
            )
            db.add(history)
            db.commit()
            raise ValueError(f"Google Sheet fetch failed: {str(e)}")

        # Update sheet status to connected
        sheet_config.status = "connected"
        sheet_config.last_checked = datetime.datetime.utcnow()
        db.commit()

        # Step 2: Load active Excel directory index once in memory
        try:
            excel_index, _, _ = ExcelProcessor.load_contacts_index(active_excel.filepath)
        except Exception as e:
            log_entry = Logs(
                recipient_name="System Excel Loader",
                phone_number="Internal",
                status="failed",
                event_type=event_type,
                details=f"Failed to index Excel spreadsheet: {str(e)}",
                campaign_id=campaign_id
            )
            db.add(log_entry)
            db.commit()
            raise ValueError(f"Excel file index failed: {str(e)}")

        # Track stats
        scanned_rows = 0
        queued_rows = 0
        skipped_rows = 0
        unmatched_rows = 0
        
        existing_queue_phones = set()
        
        # Process candidates sequentially in-memory
        for item in candidates:
            scanned_rows += 1
            try:
                gp_name = item["panchayat_name"]
                balance_str = item["balance_amount"]
                remarks = item["remarks"]
                source_row = item["source_row"]
                
                # Check balance: float parsing and validation
                balance = parse_balance(balance_str)
                latest_job = db.query(Queue).filter(Queue.name == gp_name).order_by(Queue.id.desc()).first()

                if balance is not None and balance == 0.0:
                    skipped_rows += 1
                    if latest_job and latest_job.payment_status == "pending":
                        db.query(Queue).filter(Queue.name == gp_name).update({
                            Queue.payment_status: "completed",
                            Queue.campaign_status: "completed",
                            Queue.completed_time: datetime.datetime.utcnow()
                        })
                        db.query(Queue).filter(Queue.name == gp_name, Queue.status == "pending").update({
                            Queue.status: "skipped"
                        })
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number="Internal",
                            status="info",
                            event_type=event_type,
                            details="Panchayat paid. Automatically marked campaign completed.",
                            campaign_id=campaign_id
                        )
                        db.add(log)
                    continue
                
                # Process candidate for reminder generation (Balance is None or Balance > 0)
                if balance is None or balance > 0.0:
                    # Look up phone using clean normalized name key
                    normalized_gp = ExcelProcessor.normalize_panchayat_name(gp_name)
                    phone = excel_index.get(normalized_gp)
                    
                    if not phone:
                        unmatched_rows += 1
                        skipped_item = Queue(
                            name=gp_name,
                            phone="UNKNOWN",
                            status="skipped",
                            source_row=source_row,
                            sheet_name=sheet_config.sheet_name,
                            voice_file_id=active_voice.id,
                            excel_file_id=active_excel.id,
                            campaign_id=campaign_id
                        )
                        db.add(skipped_item)
                        
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number="UNKNOWN",
                            status="warning",
                            event_type=event_type,
                            details=f"Rows skipped: No phone mapped for GP {gp_name}",
                            campaign_id=campaign_id
                        )
                        db.add(log)
                        continue
                        
                    # Phone format validation
                    if not ExcelProcessor.validate_phone(phone):
                        unmatched_rows += 1
                        skipped_item = Queue(
                            name=gp_name,
                            phone=phone,
                            status="skipped",
                            source_row=source_row,
                            sheet_name=sheet_config.sheet_name,
                            voice_file_id=active_voice.id,
                            excel_file_id=active_excel.id,
                            campaign_id=campaign_id
                        )
                        db.add(skipped_item)
                        
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number=phone,
                            status="warning",
                            event_type=event_type,
                            details=f"Rows skipped: Invalid phone format for GP {gp_name} ({phone})",
                            campaign_id=campaign_id
                        )
                        db.add(log)
                        continue
                        
                    # Duplicate check: prevent queueing twice in the same batch or if already pending/processing
                    active_exists = db.query(Queue).filter(
                        Queue.phone == phone,
                        Queue.status.in_(["pending", "processing"])
                    ).count() > 0
                    
                    if active_exists or phone in existing_queue_phones:
                        skipped_rows += 1
                        skipped_item = Queue(
                            name=gp_name,
                            phone=phone,
                            status="skipped",
                            source_row=source_row,
                            sheet_name=sheet_config.sheet_name,
                            voice_file_id=active_voice.id,
                            excel_file_id=active_excel.id,
                            campaign_id=campaign_id
                        )
                        db.add(skipped_item)
                        continue

                    settings_row = db.query(SystemSettings).first()
                    rem_interval = settings_row.reminder_interval_hours if settings_row else 6
                    max_rem = settings_row.max_reminder_count if settings_row else 4

                    next_count = 1
                    if latest_job:
                        if latest_job.campaign_status in ["stopped", "completed", "paused"]:
                            skipped_rows += 1
                            continue
                        next_count = latest_job.reminder_count + 1
                        if next_count > max_rem:
                            skipped_rows += 1
                            continue

                    # All checks passed: create pending queue item
                    new_item = Queue(
                        name=gp_name,
                        phone=phone,
                        status="pending",
                        source_row=source_row,
                        sheet_name=sheet_config.sheet_name,
                        voice_file_id=active_voice.id,
                        excel_file_id=active_excel.id,
                        reminder_count=next_count,
                        last_reminder_sent=datetime.datetime.utcnow(),
                        next_reminder_time=datetime.datetime.utcnow() + datetime.timedelta(hours=rem_interval),
                        campaign_id=campaign_id or (latest_job.campaign_id if latest_job else None),
                        campaign_status="active",
                        payment_status="pending",
                        max_reminder_count=max_rem,
                        reminder_interval=rem_interval
                    )
                    db.add(new_item)
                    existing_queue_phones.add(phone)
                    queued_rows += 1
                    
                    # Log Secretary Phone Matched & Queue Item Created
                    log = Logs(
                        recipient_name=gp_name,
                        phone_number=phone,
                        status="info",
                        event_type=event_type,
                        details=f"Contacts matched: GP {gp_name} ({phone})",
                        campaign_id=campaign_id
                    )
                    db.add(log)
                else:
                    skipped_rows += 1
                    log = Logs(
                        recipient_name=gp_name,
                        phone_number="Internal",
                        status="info",
                        event_type=event_type,
                        details=f"Rows skipped: Negative balance for GP {gp_name}",
                        campaign_id=campaign_id
                    )
                    db.add(log)
                    
            except Exception as e:
                # Catch single-row errors and continue
                unmatched_rows += 1
                try:
                    gp_name_err = item.get("panchayat_name", "Unknown GP")
                    log_err = Logs(
                        recipient_name=gp_name_err,
                        phone_number="Error",
                        status="warning",
                        event_type=event_type,
                        details=f"Failed to process row {item.get('source_row', 'unknown')}: {str(e)}",
                        campaign_id=campaign_id
                    )
                    db.add(log_err)
                except:
                    pass

        # Record QueueGenerationHistory
        history = QueueGenerationHistory(
            started_at=start_time,
            completed_at=datetime.datetime.utcnow(),
            generated_tasks=queued_rows,
            failed_tasks=skipped_rows + unmatched_rows,
            trigger_type=trigger_type,
            status="success",
            campaign_id=campaign_id
        )
        db.add(history)
        
        # Log: Queue Generation Completed
        log_end = Logs(
            recipient_name="System",
            phone_number="Internal",
            status="info",
            event_type=event_type,
            details=f"Queue generation completed. Added {queued_rows} items, skipped {skipped_rows + unmatched_rows}",
            campaign_id=campaign_id
        )
        db.add(log_end)
        
        # Update Campaign statistics if campaign_id is provided
        if campaign_id:
            from app.models.campaign import Campaign
            campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
            if campaign:
                campaign.total_panchayats = scanned_rows
                campaign.pending_panchayats = queued_rows
                campaign.completed_panchayats = 0
                campaign.failed_panchayats = skipped_rows + unmatched_rows
                campaign.updated_at = datetime.datetime.utcnow()
                
        db.commit()
        
        return {
            "status": "success",
            "addedToQueue": queued_rows,
            "skippedRows": skipped_rows + unmatched_rows
        }
