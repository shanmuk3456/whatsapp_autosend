from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional

class QueueItemResponse(BaseModel):
    id: int
    name: str
    phone: str
    status: str
    voiceFile: Optional[str] = None
    sourceRow: str
    sheetName: str
    panchayatSecretaryName: Optional[str] = None
    panchayatName: Optional[str] = None
    mobileNumber: Optional[str] = None
    completionStatus: Optional[str] = None
    createdAt: datetime
    updatedAt: datetime

    class Config:
        from_attributes = True

class WorkerTaskResponse(BaseModel):
    id: int
    name: str
    phone: str
    voiceFileDownloadUrl: str
    sourceRow: str
    panchayatSecretaryName: Optional[str] = None
    panchayatName: Optional[str] = None
    mobileNumber: Optional[str] = None
    completionStatus: Optional[str] = None

class WorkerTaskBatchResponse(BaseModel):
    tasks: List[WorkerTaskResponse]
