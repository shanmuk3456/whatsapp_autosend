from pydantic import BaseModel
from datetime import datetime

class QueueGenerationHistoryResponse(BaseModel):
    id: int
    started_at: datetime
    completed_at: datetime
    generated_tasks: int
    failed_tasks: int
    trigger_type: str
    status: str

    class Config:
        from_attributes = True
