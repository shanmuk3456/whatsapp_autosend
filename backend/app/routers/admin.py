from fastapi import APIRouter, Depends, HTTPException, Header, UploadFile, File, Form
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
from app.models.history import QueueGenerationHistory
from app.schemas.statistics import DashboardSummaryResponse
from app.schemas.settings import SystemSettingsResponse, GoogleSheetConfigurationResponse, GoogleSheetConfigurationUpdate
from app.schemas.queue import QueueItemResponse
from app.schemas.logs import LogHistoryResponse, LogResponse
from app.services.excel_processor import ExcelProcessor
from app.services.sheet_processor import SheetProcessor
from app.services.queue_generator import QueueGenerator
from app.utils.worker_tracker import WorkerTracker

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
    
    active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
    voice_name = active_voice.filename if active_voice else "No Active Audio"
    
    active_sheet = db.query(GoogleSheetConfiguration).first()
    sheet_name = active_sheet.sheet_name if active_sheet else "Not Configured"
    
    last_run = db.query(QueueGenerationHistory).filter(QueueGenerationHistory.status == "success").order_by(QueueGenerationHistory.completed_at.desc()).first()
    last_gen_str = last_run.completed_at.isoformat() + "Z" if last_run else None
    
    return DashboardSummaryResponse(
        backendStatus="online",
        workerStatus=worker_status,
        queueCount=queue_count,
        messagesSentToday=sent_today,
        failedMessages=failed_today,
        currentVoice=voice_name,
        currentGoogleSheet=sheet_name,
        lastQueueGeneration=last_gen_str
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
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    try:
        result = await QueueGenerator.generate(db, trigger_type="manual")
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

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
    db: Session = Depends(get_db)
):
    limit = 50
    offset = (page - 1) * limit
    
    query = db.query(Logs)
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
            queue_gen_interval=settings_payload.queue_gen_interval or 6
        )
        db.add(settings_row)
    else:
        settings_row.backend_url = settings_payload.backend_url
        settings_row.polling_interval = settings_payload.polling_interval
        settings_row.queue_gen_interval = settings_payload.queue_gen_interval or 6
        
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
