from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional

class WorkerLogReportRequest(BaseModel):
    queueId: int = Field(..., alias="queueId")
    status: str
    details: Optional[str] = None

    class Config:
        populate_by_name = True

class LogResponse(BaseModel):
    id: int
    name: str
    phone: str
    status: str
    createdAt: str
    type: str
    reason: str

class LogHistoryResponse(BaseModel):
    data: List[LogResponse]
    totalEntries: int
