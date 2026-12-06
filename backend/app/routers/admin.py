from fastapi import APIRouter, Depends, HTTPException, Header, UploadFile, File, Form
from sqlalchemy import func
from sqlalchemy.orm import Session
import os
import datetime
import shutil
from typing import Optional, List
from app.database import get_db
from app.config import settings
from app.models.settings import SystemSettings, GoogleSheetConfiguration
from app.models.files import ExcelFiles, VoiceFiles
from app.models.queue import Queue
from app.models.logs import Logs
from app.models.campaign import Campaign
from app.models.campaign_recipient import CampaignRecipient
from app.schemas.statistics import DashboardSummaryResponse
from app.schemas.settings import SystemSettingsResponse, GoogleSheetConfigurationResponse, GoogleSheetConfigurationUpdate
from app.schemas.queue import QueueItemResponse
from app.schemas.logs import LogHistoryResponse, LogResponse
from app.services.excel_processor import ExcelProcessor
from app.services.sheet_processor import SheetProcessor, match_directory_with_progress
from app.utils.worker_tracker import WorkerTracker
from app.utils.campaign_utils import execute_campaign_scheduler_cycle, _resolve_existing_excel_path

from fastapi.security import APIKeyHeader

router = APIRouter(prefix="/api/admin", tags=["admin"])

api_key_header = APIKeyHeader(name="X-API-KEY", auto_error=False)

# Helper function to check API key
def verify_api_key(x_api_key: Optional[str] = Depends(api_key_header)):
    if x_api_key != settings.API_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized: Invalid API Key")
    return x_api_key

@router.get("/dashboard", response_model=DashboardSummaryResponse)
def get_dashboard_summary(db: Session = Depends(get_db)):
    settings_row = db.query(SystemSettings).first()
    polling_interval = settings_row.polling_interval if settings_row else 15
    
    worker_status = WorkerTracker.get_status(polling_interval)
    
    queue_count = db.query(Queue).filter(Queue.status == "pending").count()
    
    today_start = datetime.datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    sent_today = db.query(Queue).filter(Queue.status == "sent", Queue.updated_at >= today_start).count()
    failed_today = db.query(Queue).filter(Queue.status == "failed", Queue.updated_at >= today_start).count()
    
    voice_name = "Not Required"
    
    active_sheet = db.query(GoogleSheetConfiguration).first()
    sheet_name = active_sheet.sheet_name if active_sheet else "Not Configured"
    
    # Campaign status & statistics calculations
    active_campaign = db.query(Campaign).filter(
        Campaign.status.in_(["Running", "Paused", "Waiting", "Dispatching", "GeneratingQueue", "CheckingPayments"])
    ).first()
    
    # If no active campaign, get the latest campaign
    if not active_campaign:
        active_campaign = db.query(Campaign).order_by(Campaign.id.desc()).first()

    last_gen_str = active_campaign.last_successful_scheduler_run.isoformat() + "Z" if active_campaign and active_campaign.last_successful_scheduler_run else None
        
    campaign_name = None
    campaign_status = "idle"
    total_panchayats = 0
    completed_panchayats = 0
    pending_panchayats = 0
    reminder_count = 0
    last_sent_str = None
    next_time_str = None
    remaining_time = "--"
    
    if active_campaign:
        campaign_name = f"{active_campaign.campaign_code} - {active_campaign.campaign_name}"
        campaign_status = active_campaign.status
        
        total_panchayats = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == active_campaign.id).count()
        completed_panchayats = db.query(CampaignRecipient).filter(
            CampaignRecipient.campaign_id == active_campaign.id,
            CampaignRecipient.status.in_(["Paid", "Completed"])
        ).count()
        pending_panchayats = total_panchayats - completed_panchayats
        
        reminder_count = db.query(func.max(CampaignRecipient.last_reminder_number)).filter(
            CampaignRecipient.campaign_id == active_campaign.id
        ).scalar() or 0
        
        last_sent_dt = db.query(func.max(CampaignRecipient.last_reminder_time)).filter(
            CampaignRecipient.campaign_id == active_campaign.id
        ).scalar()
        if not last_sent_dt:
            last_sent_dt = active_campaign.last_scheduler_run
        last_sent_str = last_sent_dt.isoformat() + "Z" if last_sent_dt else None
        
        next_time_dt = db.query(func.min(CampaignRecipient.next_reminder_time)).filter(
            CampaignRecipient.campaign_id == active_campaign.id,
            CampaignRecipient.status == "Waiting",
            CampaignRecipient.next_reminder_time != None
        ).scalar()
        next_time_str = next_time_dt.isoformat() + "Z" if next_time_dt else None
        
        if next_time_dt:
            diff = next_time_dt - datetime.datetime.utcnow()
            if diff.total_seconds() <= 0:
                remaining_time = "NOW"
            else:
                h = int(diff.total_seconds() // 3600)
                m = int((diff.total_seconds() % 3600) // 60)
                remaining_time = f"{h}h {m}m"
                
    auto_repeat = settings_row.enable_automatic_repeat if settings_row else True
    scheduler_status = "Active" if auto_repeat else "Disabled"
    
    return DashboardSummaryResponse(
        backendStatus="online",
        workerStatus=worker_status,
        queueCount=queue_count,
        messagesSentToday=sent_today,
        failedMessages=failed_today,
        currentVoice=voice_name,
        currentGoogleSheet=sheet_name,
        lastQueueGeneration=last_gen_str,
        campaignName=campaign_name,
        campaignStatus=campaign_status,
        totalPanchayats=total_panchayats,
        completedPanchayats=completed_panchayats,
        pendingPanchayats=pending_panchayats,
        reminderCount=reminder_count,
        lastReminderSent=last_sent_str,
        nextReminderTime=next_time_str,
        remainingTime=remaining_time,
        automaticSchedulerStatus=scheduler_status
    )

@router.post("/excel/upload")
def upload_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    if not file.filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Only Excel spreadsheets (.xlsx, .xls) are supported.")
        
    # Save file
    timestamp = int(datetime.datetime.utcnow().timestamp())
    clean_filename = f"excel_{timestamp}_{file.filename}"
    filepath = os.path.join(settings.UPLOAD_EXCEL_DIR, clean_filename)
    
    try:
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Parse Excel index once to get contact counts
        _, total_contacts, duplicates = ExcelProcessor.load_contacts_index(filepath)
    except Exception as e:
        if os.path.exists(filepath):
            os.remove(filepath)
        raise HTTPException(status_code=422, detail=f"Failed to parse Excel file columns: {str(e)}")
        
    # Mark old excel files as inactive
    db.query(ExcelFiles).update({ExcelFiles.is_active: False})
    
    # Save record
    size_mb = os.path.getsize(filepath) / (1024 * 1024)
    size_str = f"{size_mb:.1f} MB"
    
    new_excel = ExcelFiles(
        filename=file.filename,
        filepath=filepath,
        filesize=size_str,
        total_contacts=total_contacts,
        is_active=True
    )
    db.add(new_excel)
    
    # Add System log
    log = Logs(
        recipient_name="System Excel Uploader",
        phone_number="Internal",
        status="info",
        event_type="Manual Queue",
        details=f"Excel uploaded: {file.filename} containing {total_contacts} contacts"
    )
    db.add(log)
    db.commit()
    
    return {
        "filename": file.filename,
        "totalContacts": total_contacts,
        "uploadedAt": new_excel.uploaded_at.isoformat() + "Z"
    }

@router.post("/voice/upload")
def upload_voice(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    if not file.filename.endswith((".mp3", ".wav")):
        raise HTTPException(status_code=400, detail="Unsupported audio format. Only MP3 and WAV files are supported.")
        
    timestamp = int(datetime.datetime.utcnow().timestamp())
    clean_filename = f"voice_{timestamp}_{file.filename}"
    filepath = os.path.join(settings.UPLOAD_VOICE_DIR, clean_filename)
    
    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Mark old voice files inactive
    db.query(VoiceFiles).update({VoiceFiles.is_active: False})
    
    size_mb = os.path.getsize(filepath) / (1024 * 1024)
    size_str = f"{size_mb:.1f} MB"
    
    # Mock duration for dev simplicity
    mock_duration = "01:45"
    
    new_voice = VoiceFiles(
        filename=file.filename,
        filepath=filepath,
        filesize=size_str,
        duration=mock_duration,
        is_active=True
    )
    db.add(new_voice)
    
    log = Logs(
        recipient_name="System Voice Uploader",
        phone_number="Internal",
        status="info",
        event_type="Manual Queue",
        details=f"Voice uploaded: {file.filename} ({size_str})"
    )
    db.add(log)
    db.commit()
    
    return {
        "filename": file.filename,
        "duration": mock_duration,
        "fileSize": size_str,
        "status": "live"
    }

@router.post("/sheet/configure", response_model=GoogleSheetConfigurationResponse)
async def configure_sheet(
    config_update: GoogleSheetConfigurationUpdate,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    # Try fetching public URL
    try:
        # Validate CSV export link extraction and check connectivity
        await SheetProcessor.fetch_and_parse(config_update.spreadsheet_url, config_update.sheet_name)
        status = "connected"
    except Exception as e:
        status = "disconnected"
        raise HTTPException(
            status_code=400,
            detail=f"Cannot reach or parse spreadsheet. Ensure anyone with link can view. Details: {str(e)}"
        )
        
    # Save or update config
    sheet_config = db.query(GoogleSheetConfiguration).first()
    if not sheet_config:
        sheet_config = GoogleSheetConfiguration(
            spreadsheet_url=config_update.spreadsheet_url,
            sheet_name=config_update.sheet_name,
            status=status
        )
        db.add(sheet_config)
    else:
        sheet_config.spreadsheet_url = config_update.spreadsheet_url
        sheet_config.sheet_name = config_update.sheet_name
        sheet_config.status = status
        sheet_config.last_checked = datetime.datetime.utcnow()
        
    log = Logs(
        recipient_name="System Sheet Configurer",
        phone_number="Internal",
        status="info",
        event_type="Sheet Sync",
        details=f"Google Sheet configured: {config_update.spreadsheet_url} (Tab: {config_update.sheet_name})"
    )
    db.add(log)
    db.commit()
    db.refresh(sheet_config)
    return sheet_config

@router.post("/queue/generate")
async def manual_generate_queue(
    campaign_id: Optional[int] = None,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    target_id = campaign_id
    if not target_id:
        active = db.query(Campaign).filter(
            Campaign.status.in_(["Running", "Waiting", "Dispatching", "GeneratingQueue", "CheckingPayments"])
        ).first()
        if not active:
            active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
            active_sheet = db.query(GoogleSheetConfiguration).first()
            if not active_excel or not active_sheet:
                raise HTTPException(status_code=400, detail="Please upload the Secretary Directory Excel and configure a Google Sheet first.")
            active = Campaign(
                campaign_code=f"AUTO-{int(datetime.datetime.utcnow().timestamp())}",
                campaign_name="Progress Check",
                campaign_type="Progress Check",
                google_sheet_config_id=active_sheet.id,
                excel_file_id=active_excel.id,
                reminder_interval_value=6,
                reminder_interval_unit="hours",
                max_reminders=4,
                scheduler_enabled=False,
                status="Running",
                started_at=datetime.datetime.utcnow(),
            )
            db.add(active)
            db.commit()
            db.refresh(active)
        target_id = active.id
    await execute_campaign_scheduler_cycle(target_id, db)
    added_count = db.query(Queue).filter(Queue.campaign_id == target_id, Queue.status == "pending").count()
    completed_count = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == target_id, CampaignRecipient.status == "Paid").count()
    return {
        "status": "success",
        "campaign_id": target_id,
        "addedToQueue": added_count,
        "skippedRows": completed_count,
    }

@router.get("/queue", response_model=List[QueueItemResponse])
def get_queue(db: Session = Depends(get_db)):
    queue_items = db.query(Queue).order_by(Queue.id.asc()).all()
    
    response = []
    for item in queue_items:
        # Load audio filename if present
        v_file = db.query(VoiceFiles).filter(VoiceFiles.id == item.voice_file_id).first()
        v_name = v_file.filename if v_file else None
        
        response.append(
            QueueItemResponse(
                id=item.id,
                name=item.name,
                phone=item.phone,
                status=item.status,
                voiceFile=v_name,
                sourceRow=item.source_row,
                sheetName=item.sheet_name,
                panchayatSecretaryName=item.secretary_name,
                panchayatName=item.name,
                mobileNumber=item.phone,
                completionStatus=item.completion_status,
                createdAt=item.created_at,
                updatedAt=item.updated_at
            )
        )
    return response

@router.delete("/queue")
def clear_queue(
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    # Purge Queue items
    db.query(Queue).delete()
    
    log = Logs(
        recipient_name="System Admin Reset",
        phone_number="Internal",
        status="info",
        event_type="Manual Queue",
        details="Cleared all message queue dispatches."
    )
    db.add(log)
    db.commit()
    return {"status": "cleared"}

@router.get("/logs", response_model=LogHistoryResponse)
def get_logs(
    page: int = 1,
    search: Optional[str] = None,
    campaign_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    limit = 50
    offset = (page - 1) * limit
    
    query = db.query(Logs)
    if campaign_id is not None:
        query = query.filter(Logs.campaign_id == campaign_id)
        
    if search:
        query = query.filter(
            Logs.recipient_name.like(f"%{search}%") | 
            Logs.phone_number.like(f"%{search}%") |
            Logs.details.like(f"%{search}%")
        )
        
    total = query.count()
    logs_rows = query.order_by(Logs.time_utc.desc()).offset(offset).limit(limit).all()
    
    data = []
    for log in logs_rows:
        time_str = log.time_utc.strftime("%I:%M:%S %p")
        data.append(
            LogResponse(
                id=log.id,
                name=log.recipient_name,
                phone=log.phone_number,
                status=log.status,
                createdAt=time_str,
                type=log.event_type,
                reason=log.details or "-"
            )
        )
        
    return LogHistoryResponse(data=data, totalEntries=total)

@router.get("/settings", response_model=SystemSettingsResponse)
def get_settings(db: Session = Depends(get_db)):
    settings_row = db.query(SystemSettings).first()
    if not settings_row:
        settings_row = SystemSettings(
            backend_url="https://whatsapp-autosend-backend.onrender.com",
            polling_interval=15,
            app_version="v2.4.1 (Stable Release)",
            queue_gen_interval=6,
            reminder_interval_hours=6,
            max_reminder_count=4,
            enable_automatic_repeat=True,
            stop_after_payment=True,
            auto_disable_completed_campaign=True
        )
        db.add(settings_row)
        db.commit()
        db.refresh(settings_row)
    return settings_row

@router.post("/settings")
def update_settings(
    settings_payload: SystemSettingsResponse,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    # Find settings row
    settings_row = db.query(SystemSettings).first()
    if not settings_row:
        settings_row = SystemSettings(
            backend_url=settings_payload.backend_url,
            polling_interval=settings_payload.polling_interval,
            queue_gen_interval=settings_payload.queue_gen_interval or 6,
            reminder_interval_hours=settings_payload.reminder_interval_hours if settings_payload.reminder_interval_hours is not None else 6,
            max_reminder_count=settings_payload.max_reminder_count if settings_payload.max_reminder_count is not None else 4,
            enable_automatic_repeat=settings_payload.enable_automatic_repeat if settings_payload.enable_automatic_repeat is not None else True,
            stop_after_payment=settings_payload.stop_after_payment if settings_payload.stop_after_payment is not None else True,
            auto_disable_completed_campaign=settings_payload.auto_disable_completed_campaign if settings_payload.auto_disable_completed_campaign is not None else True
        )
        db.add(settings_row)
    else:
        settings_row.backend_url = settings_payload.backend_url
        settings_row.polling_interval = settings_payload.polling_interval
        settings_row.queue_gen_interval = settings_payload.queue_gen_interval or 6
        settings_row.reminder_interval_hours = settings_payload.reminder_interval_hours if settings_payload.reminder_interval_hours is not None else 6
        settings_row.max_reminder_count = settings_payload.max_reminder_count if settings_payload.max_reminder_count is not None else 4
        settings_row.enable_automatic_repeat = settings_payload.enable_automatic_repeat if settings_payload.enable_automatic_repeat is not None else True
        settings_row.stop_after_payment = settings_payload.stop_after_payment if settings_payload.stop_after_payment is not None else True
        settings_row.auto_disable_completed_campaign = settings_payload.auto_disable_completed_campaign if settings_payload.auto_disable_completed_campaign is not None else True
        
    log = Logs(
        recipient_name="System Admin settings",
        phone_number="Internal",
        status="info",
        event_type="Manual Queue",
        details=f"Settings updated: polling interval = {settings_payload.polling_interval}s"
    )
    db.add(log)
    db.commit()
    return {"status": "saved"}

@router.post("/campaign/pause")
def pause_campaign(db: Session = Depends(get_db), api_key: str = Depends(verify_api_key)):
    # Update campaign_status to paused for all active queue items
    db.query(Queue).filter(Queue.campaign_status == "active").update({Queue.campaign_status: "paused"})
    
    log = Logs(
        recipient_name="System",
        phone_number="Internal",
        status="info",
        event_type="Campaign Management",
        details="Campaign paused by administrator"
    )
    db.add(log)
    db.commit()
    return {"status": "paused"}

@router.post("/campaign/resume")
def resume_campaign(db: Session = Depends(get_db), api_key: str = Depends(verify_api_key)):
    settings_row = db.query(SystemSettings).first()
    interval_hours = settings_row.reminder_interval_hours if settings_row else 6
    
    # Resume paused campaigns: set status to active and shift next_reminder_time to NOW + interval
    paused_items = db.query(Queue).filter(Queue.campaign_status == "paused").all()
    for item in paused_items:
        item.campaign_status = "active"
        item.next_reminder_time = datetime.datetime.utcnow() + datetime.timedelta(hours=interval_hours)
        
    log = Logs(
        recipient_name="System",
        phone_number="Internal",
        status="info",
        event_type="Campaign Management",
        details="Campaign resumed by administrator"
    )
    db.add(log)
    db.commit()
    return {"status": "active"}

@router.post("/campaign/stop")
def stop_campaign(db: Session = Depends(get_db), api_key: str = Depends(verify_api_key)):
    # Update status to stopped, and clear pending queue dispatches
    db.query(Queue).filter(Queue.campaign_status.in_(["active", "paused"])).update({
        Queue.campaign_status: "stopped",
        Queue.stopped_by: "Admin"
    }, synchronize_session=False)
    
    # Cancel future/pending dispatches
    db.query(Queue).filter(Queue.status == "pending").update({Queue.status: "skipped"})
    
    log = Logs(
        recipient_name="System",
        phone_number="Internal",
        status="info",
        event_type="Campaign Management",
        details="Campaign stopped by administrator"
    )
    db.add(log)
    db.commit()
    return {"status": "stopped"}

@router.get("/excel/active")
def get_active_excel(db: Session = Depends(get_db)):
    active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).order_by(ExcelFiles.id.desc()).first()
    if not active_excel:
        return None

    resolved_path = _resolve_existing_excel_path(active_excel.filepath)
    if not resolved_path or not os.path.exists(resolved_path):
        return None

    try:
        index, total, duplicates = ExcelProcessor.load_contacts_index(resolved_path)
        valid_count = sum(1 for p in index.values() if ExcelProcessor.validate_phone(p))
        invalid_count = total - valid_count
        return {
            "id": active_excel.id,
            "filename": active_excel.filename,
            "uploaded_at": active_excel.uploaded_at.isoformat() + "Z",
            "filesize": active_excel.filesize,
            "total_contacts": total,
            "valid_contacts": valid_count,
            "invalid_contacts": invalid_count,
            "duplicates": duplicates
        }
    except Exception:
        return None

@router.get("/excel/contacts")
def get_excel_contacts(db: Session = Depends(get_db)):
    active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).order_by(ExcelFiles.id.desc()).first()
    if not active_excel:
        return []

    resolved_path = _resolve_existing_excel_path(active_excel.filepath)
    if not resolved_path or not os.path.exists(resolved_path):
        return []

    try:
        directory, _, _ = ExcelProcessor.load_secretary_directory(resolved_path)
        contacts_list = []
        for entry in directory.values():
            phone_val = entry["mobile_number"]
            is_valid = ExcelProcessor.validate_phone(phone_val)
            variables = [f"GP: {entry['panchayat_name']}"]
            if entry["secretary_name"]:
                variables.append(f"Secretary: {entry['secretary_name']}")
            contacts_list.append({
                "name": entry["panchayat_name"],
                "secretary_name": entry["secretary_name"],
                "phone": phone_val,
                "variables": variables,
                "status": "Valid" if is_valid else "Invalid"
            })
        return contacts_list
    except Exception as e:
        print(f"Failed to read contacts: {e}")
        return []

@router.get("/voice/active")
def get_active_voice(db: Session = Depends(get_db)):
    active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
    if not active_voice:
        return None
    return {
        "id": active_voice.id,
        "filename": active_voice.filename,
        "uploaded_at": active_voice.uploaded_at.isoformat() + "Z",
        "filesize": active_voice.filesize,
        "duration": active_voice.duration,
        "is_active": active_voice.is_active
    }

@router.get("/sheet/config")
async def get_sheet_config(db: Session = Depends(get_db)):
    sheet_config = db.query(GoogleSheetConfiguration).first()
    if not sheet_config:
        return None
    try:
        rows = await SheetProcessor.fetch_and_parse(sheet_config.spreadsheet_url, sheet_config.sheet_name)
        total_rows = len(rows)
        pending_payments = sum(1 for item in rows if not item.get("is_complete", False))
        paid_records = total_rows - pending_payments
                
        return {
            "id": sheet_config.id,
            "spreadsheet_url": sheet_config.spreadsheet_url,
            "sheet_name": sheet_config.sheet_name,
            "status": sheet_config.status,
            "last_checked": sheet_config.last_checked.isoformat() + "Z" if sheet_config.last_checked else "Never",
            "total_rows": total_rows,
            "pending_payments": pending_payments,
            "paid_records": paid_records
        }
    except Exception:
        return {
            "id": sheet_config.id,
            "spreadsheet_url": sheet_config.spreadsheet_url,
            "sheet_name": sheet_config.sheet_name,
            "status": sheet_config.status,
            "last_checked": sheet_config.last_checked.isoformat() + "Z" if sheet_config.last_checked else "Never",
            "total_rows": 0,
            "pending_payments": 0,
            "paid_records": 0
        }


@router.get("/sheet/preview")
async def get_sheet_preview(db: Session = Depends(get_db)):
    sheet_config = db.query(GoogleSheetConfiguration).first()
    if not sheet_config:
        return []
    try:
        rows = await SheetProcessor.fetch_and_parse(sheet_config.spreadsheet_url, sheet_config.sheet_name)
        return rows[:25]
    except Exception:
        return []


@router.post("/progress/check")
def check_progress_excel(
    file: UploadFile = File(...),
    queue: bool = False,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    if not file.filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Only Excel spreadsheets (.xlsx, .xls) are supported.")

    active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).order_by(ExcelFiles.id.desc()).first()
    resolved_path = _resolve_existing_excel_path(active_excel.filepath) if active_excel else None
    if not active_excel or not resolved_path or not os.path.exists(resolved_path):
        raise HTTPException(status_code=400, detail="No active Secretary Directory Excel file found. Please upload it first.")

    timestamp = int(datetime.datetime.utcnow().timestamp())
    temp_path = os.path.join(settings.TEMP_DIR, f"progress_{timestamp}_{file.filename}")
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        progress_rows = SheetProcessor.parse_excel(temp_path)
        directory, _, _ = ExcelProcessor.load_secretary_directory(resolved_path)
        result = match_directory_with_progress(directory, progress_rows)

        if queue:
            # Replace earlier records so no stale pending items remain
            db.query(Queue).delete()
            queued_count = 0
            for item in result["attention_required"]:
                phone = item["mobile_number"]
                if not phone or not ExcelProcessor.validate_phone(phone):
                    continue
                db.add(Queue(
                    name=item["panchayat_name"],
                    phone=phone,
                    secretary_name=item["panchayat_secretary_name"],
                    completion_status=item["completion_status"],
                    status="pending",
                    source_row=item["source_row"],
                    sheet_name=file.filename,
                    excel_file_id=active_excel.id,
                    reminder_count=1,
                    campaign_status="active",
                    payment_status="pending",
                ))
                queued_count += 1
            db.commit()
            result["queued_count"] = queued_count

        return result
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to process progress spreadsheet: {str(e)}")
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)
