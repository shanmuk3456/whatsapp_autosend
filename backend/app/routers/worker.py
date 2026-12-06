from fastapi import APIRouter, Depends, HTTPException, Header, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
import os
from typing import Optional
from datetime import datetime
from app.database import get_db
from app.models.queue import Queue
from app.models.files import VoiceFiles
from app.models.logs import Logs
from app.models.reminder_history import ReminderHistory
from app.utils.campaign_utils import update_campaign_stats
from app.schemas.queue import WorkerTaskBatchResponse, WorkerTaskResponse
from app.schemas.logs import WorkerLogReportRequest
from app.utils.worker_tracker import WorkerTracker
from app.config import settings

from fastapi.security import APIKeyHeader

router = APIRouter(prefix="/api/worker", tags=["worker"])

api_key_header = APIKeyHeader(name="X-API-KEY", auto_error=False)

# Helper function to check API key
def verify_api_key(x_api_key: Optional[str] = Depends(api_key_header)):
    if x_api_key != settings.API_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized: Invalid API Key")
    return x_api_key

@router.get("/tasks", response_model=WorkerTaskBatchResponse)
def get_tasks(
    request: Request,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    # Track poll event
    user_agent = request.headers.get("User-Agent", "Android Worker Device")
    WorkerTracker.update(user_agent)
    
    # Retrieve up to 20 pending queue items
    pending_items = (
        db.query(Queue)
        .filter(Queue.status == "pending")
        .order_by(Queue.created_at.asc())
        .limit(20)
        .all()
    )
    
    tasks = []
    for item in pending_items:
        # Mark as processing
        item.status = "processing"
        
        tasks.append(
            WorkerTaskResponse(
                id=item.id,
                name=item.name,
                phone=item.phone,
                voiceFileDownloadUrl="/api/worker/voice/active",
                sourceRow=item.source_row,
                panchayatSecretaryName=item.secretary_name,
                panchayatName=item.name,
                mobileNumber=item.phone,
                completionStatus=item.completion_status,
            )
        )
        
    if pending_items:
        log_worker = Logs(
            recipient_name="Android Worker",
            phone_number="Internal",
            status="info",
            event_type="Android Worker",
            details=f"Worker task requested: claimed {len(pending_items)} pending items"
        )
        db.add(log_worker)
        
    db.commit()
    return WorkerTaskBatchResponse(tasks=tasks)

@router.get("/voice/active")
def get_active_voice(
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
    if not active_voice or not os.path.exists(active_voice.filepath):
        raise HTTPException(status_code=404, detail="Active voice broadcast audio file not found.")
        
    return FileResponse(
        path=active_voice.filepath,
        media_type="audio/mpeg",
        filename=active_voice.filename
    )

@router.post("/logs/report")
def report_log(
    report: WorkerLogReportRequest,
    request: Request,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key)
):
    from app.models.campaign_recipient import CampaignRecipient

    # Find matching queue item
    queue_item = db.query(Queue).filter(Queue.id == report.queueId).first()
    if not queue_item:
        raise HTTPException(status_code=404, detail=f"Queue item with ID {report.queueId} not found.")
        
    # Update status (sent or failed)
    status_lower = report.status.lower()
    if status_lower in ["sent", "failed"]:
        queue_item.status = status_lower
    else:
        raise HTTPException(status_code=400, detail="Invalid report status. Must be 'sent' or 'failed'.")
        
    # Append log entry
    log_entry = Logs(
        recipient_name=queue_item.name,
        phone_number=queue_item.phone,
        status="sent" if status_lower == "sent" else "failed",
        event_type="Android Worker",
        details=report.details or f"Reported delivery status: {report.status}",
        queue_id=queue_item.id,
        campaign_id=queue_item.campaign_id
    )
    db.add(log_entry)
    
    # Update matching CampaignRecipient status to Waiting
    if queue_item.campaign_id:
        recipient = db.query(CampaignRecipient).filter(
            CampaignRecipient.campaign_id == queue_item.campaign_id,
            CampaignRecipient.recipient_name == queue_item.name
        ).first()
        if recipient:
            recipient.status = "Waiting"
            recipient.updated_at = datetime.utcnow()

    # Update matching ReminderHistory entry by queue_id
    history_item = db.query(ReminderHistory).filter(ReminderHistory.queue_id == queue_item.id).first()
    if history_item:
        history_item.status = status_lower
        history_item.worker_result = report.details or f"Reported delivery status: {report.status}"
        history_item.completion_time = datetime.utcnow()
        
        # Store metadata
        history_item.worker = report.worker_id or request.headers.get("User-Agent")
        history_item.worker_id = report.worker_id
        history_item.device_id = report.device_id
        history_item.android_version = report.android_version
        history_item.app_version = report.app_version
        
        if status_lower == "failed":
            history_item.failure_reason = report.details or "Unknown worker failure"
            
    db.commit()
    
    # Re-calculate campaign stats
    if queue_item.campaign_id:
        update_campaign_stats(db, queue_item.campaign_id)
        
    return {"status": "recorded"}
