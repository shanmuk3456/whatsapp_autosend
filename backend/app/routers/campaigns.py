from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime
from typing import List, Optional
from app.database import get_db
from app.models.campaign import Campaign
from app.models.queue import Queue
from app.models.logs import Logs
from app.models.history import QueueGenerationHistory
from app.models.settings import GoogleSheetConfiguration
from app.models.files import ExcelFiles, VoiceFiles
from app.models.campaign_recipient import CampaignRecipient
from app.models.reminder_history import ReminderHistory
from app.utils.campaign_utils import execute_campaign_scheduler_cycle, update_campaign_stats
from app.schemas.campaign import CampaignCreate, CampaignUpdate, CampaignResponse, CampaignSummaryResponse
from app.routers.admin import verify_api_key

router = APIRouter(prefix="/api/admin/campaigns", tags=["campaigns"])

@router.get("", response_model=List[CampaignResponse])
def get_campaigns(
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    return db.query(Campaign).order_by(Campaign.created_at.desc()).all()

@router.post("", response_model=CampaignResponse)
def create_campaign(
    campaign_payload: CampaignCreate,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    code = campaign_payload.campaign_code
    if not code:
        import random
        random_suffix = random.randint(100, 999)
        current_year = datetime.utcnow().year
        code = f"CESS-{current_year}-{random_suffix}"
        # Ensure uniqueness
        while db.query(Campaign).filter(Campaign.campaign_code == code).first():
            random_suffix = random.randint(100, 999)
            code = f"CESS-{current_year}-{random_suffix}"
    else:
        existing = db.query(Campaign).filter(Campaign.campaign_code == code).first()
        if existing:
            raise HTTPException(status_code=400, detail=f"Campaign with code '{code}' already exists.")
        
    sheet_id = campaign_payload.google_sheet_config_id
    if not sheet_id:
        active_sheet = db.query(GoogleSheetConfiguration).first()
        sheet_id = active_sheet.id if active_sheet else None
        
    excel_id = campaign_payload.excel_file_id
    if not excel_id:
        active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
        excel_id = active_excel.id if active_excel else None
        
    voice_id = campaign_payload.voice_file_id
    if not voice_id:
        active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
        voice_id = active_voice.id if active_voice else None
        
    db_campaign = Campaign(
        campaign_code=code,
        campaign_name=campaign_payload.campaign_name,
        campaign_type=campaign_payload.campaign_type or "Library Cess",
        description=campaign_payload.description,
        google_sheet_config_id=sheet_id,
        excel_file_id=excel_id,
        voice_file_id=voice_id,
        reminder_interval_value=campaign_payload.reminder_interval_value,
        reminder_interval_unit=campaign_payload.reminder_interval_unit,
        max_reminders=campaign_payload.max_reminders,
        scheduler_enabled=campaign_payload.scheduler_enabled if campaign_payload.scheduler_enabled is not None else False,
        status="Draft"
    )
    db.add(db_campaign)
    db.commit()
    db.refresh(db_campaign)
    return db_campaign

@router.put("/{id}", response_model=CampaignResponse)
def update_campaign(
    id: int,
    campaign_payload: CampaignUpdate,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    for key, value in campaign_payload.model_dump(exclude_unset=True).items():
        setattr(campaign, key, value)
        
    campaign.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(campaign)
    return campaign

@router.delete("/{id}")
def delete_campaign(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    # Disassociate queue items, logs, and histories
    db.query(Queue).filter(Queue.campaign_id == id).update({Queue.campaign_id: None})
    db.query(Logs).filter(Logs.campaign_id == id).update({Logs.campaign_id: None})
    db.query(QueueGenerationHistory).filter(QueueGenerationHistory.campaign_id == id).update({QueueGenerationHistory.campaign_id: None})
    
    db.delete(campaign)
    db.commit()
    return {"status": "deleted"}

@router.get("/{id}/summary", response_model=CampaignSummaryResponse)
def get_campaign_summary(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    # Recalculate statistics using our campaign_utils
    update_campaign_stats(db, id)
    
    # Query statistics counts from CampaignRecipient
    total_rec = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == id).count()
    pending_rec = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == id, CampaignRecipient.status.in_(["Pending", "Waiting", "Dispatching"])).count()
    completed_rec = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == id, CampaignRecipient.status == "Paid").count()
    failed_rec = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == id, CampaignRecipient.status == "Failed").count()
    cancelled_rec = db.query(CampaignRecipient).filter(CampaignRecipient.campaign_id == id, CampaignRecipient.status == "Cancelled").count()
    
    # Query next reminder time (minimum next_reminder_time of any Waiting recipient)
    next_rem = db.query(CampaignRecipient.next_reminder_time).filter(
        CampaignRecipient.campaign_id == id,
        CampaignRecipient.status == "Waiting",
        CampaignRecipient.next_reminder_time != None
    ).order_by(CampaignRecipient.next_reminder_time.asc()).first()
    next_reminder_str = next_rem[0].isoformat() + "Z" if next_rem else None

    statistics = {
        "total": total_rec,
        "pending": pending_rec,
        "completed": completed_rec,
        "failed": failed_rec,
        "skipped": cancelled_rec, # Map Cancelled recipients to skipped UI slot
        "next_reminder_time": next_reminder_str
    }
    
    # Fetch recent items in Queue
    recent_queue = db.query(Queue).filter(Queue.campaign_id == id).order_by(Queue.updated_at.desc()).limit(15).all()
    queue_data = [
        {
            "id": q.id,
            "name": q.name,
            "phone": q.phone,
            "status": q.status,
            "sourceRow": q.source_row,
            "sheetName": q.sheet_name,
            "createdAt": q.created_at,
            "updatedAt": q.updated_at
        } for q in recent_queue
    ]
    
    # Fetch recent reminder histories
    recent_history = db.query(ReminderHistory).filter(ReminderHistory.campaign_id == id).order_by(ReminderHistory.execution_time.desc()).limit(15).all()
    history_data = [
        {
            "id": h.id,
            "recipient_name": h.recipient_name,
            "phone_number": h.phone_number,
            "reminder_number": h.reminder_number,
            "execution_time": h.execution_time.isoformat() + "Z" if h.execution_time else None,
            "completion_time": h.completion_time.isoformat() + "Z" if h.completion_time else None,
            "status": h.status,
            "worker": h.worker or "",
            "worker_result": h.worker_result or "",
            "failure_reason": h.failure_reason or ""
        } for h in recent_history
    ]
    
    # Fetch recent Logs
    recent_logs = db.query(Logs).filter(Logs.campaign_id == id).order_by(Logs.time_utc.desc()).limit(15).all()
    logs_data = [
        {
            "id": l.id,
            "name": l.recipient_name,
            "phone": l.phone_number,
            "status": l.status,
            "createdAt": l.time_utc.isoformat() + "Z",
            "type": l.event_type,
            "reason": l.details or ""
        } for l in recent_logs
    ]
    
    return {
        "details": campaign,
        "statistics": statistics,
        "queue_summary": {
            "data": queue_data,
            "total": total_rec
        },
        "history_summary": history_data,
        "recent_logs": logs_data
    }

@router.post("/{id}/run-now", response_model=CampaignResponse)
async def run_campaign_now(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    try:
        await execute_campaign_scheduler_cycle(id, db)
    except FileNotFoundError as fnf:
        raise HTTPException(status_code=400, detail=str(fnf))
    except Exception as ex:
        raise HTTPException(status_code=400, detail=f"Failed execution cycle: {str(ex)}")
    
    db.refresh(campaign)
    return campaign

@router.post("/{id}/start", response_model=CampaignResponse)
def start_campaign(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    import os
    # Get active or linked Excel & Voice files
    excel_id = campaign.excel_file_id
    if not excel_id:
        active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
    else:
        active_excel = db.query(ExcelFiles).filter(ExcelFiles.id == excel_id).first()
        
    voice_id = campaign.voice_file_id
    if not voice_id:
        active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
    else:
        active_voice = db.query(VoiceFiles).filter(VoiceFiles.id == voice_id).first()
        
    if not active_excel or not os.path.exists(active_excel.filepath):
        abs_path = os.path.abspath(active_excel.filepath) if active_excel else "None"
        raise HTTPException(
            status_code=400,
            detail=f"Cannot start campaign: Active Excel file is missing at path: {abs_path}. Please upload the file again."
        )
        
    if not active_voice or not os.path.exists(active_voice.filepath):
        abs_path = os.path.abspath(active_voice.filepath) if active_voice else "None"
        raise HTTPException(
            status_code=400,
            detail=f"Cannot start campaign: Active Voice file is missing at path: {abs_path}. Please upload the file again."
        )

    campaign.status = "Running"
    campaign.started_at = datetime.utcnow()
    campaign.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(campaign)
    return campaign

@router.post("/{id}/pause", response_model=CampaignResponse)
def pause_campaign(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    campaign.status = "Paused"
    campaign.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(campaign)
    return campaign

@router.post("/{id}/resume", response_model=CampaignResponse)
def resume_campaign(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    campaign.status = "Running"
    campaign.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(campaign)
    return campaign

@router.post("/{id}/stop", response_model=CampaignResponse)
def stop_campaign(
    id: int,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    campaign = db.query(Campaign).filter(Campaign.id == id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
        
    campaign.status = "Cancelled"
    campaign.completed_at = datetime.utcnow()
    campaign.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(campaign)
    return campaign
