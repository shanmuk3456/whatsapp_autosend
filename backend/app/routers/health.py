from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
import datetime
from app.database import get_db
from app.models.settings import SystemSettings
from app.utils.worker_tracker import WorkerTracker

router = APIRouter(prefix="/api", tags=["health"])

@router.get("/health")
def get_health(db: Session = Depends(get_db)):
    settings_row = db.query(SystemSettings).first()
    polling_interval = settings_row.polling_interval if settings_row else 15
    
    current_time_str = datetime.datetime.now().strftime("%I:%M:%S %p")
    worker_status = WorkerTracker.get_status(polling_interval)
    
    return {
        "backendStatus": "online",
        "workerStatus": worker_status,
        "currentTime": current_time_str,
        "connectedDeviceName": WorkerTracker.device_name
    }
