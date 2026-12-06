from pydantic import BaseModel
from typing import List, Optional


class QueueItemResponse(BaseModel):
    id: int
    panchayatSecretaryName: Optional[str] = None
    panchayatName: str
    mobileNumber: str
    completionStatus: Optional[str] = None
    status: str
    sourceRow: str
    sheetName: str

    class Config:
        from_attributes = True


class WorkerTaskResponse(BaseModel):
    id: int
    panchayatSecretaryName: Optional[str] = None
    panchayatName: str
    mobileNumber: str
    completionStatus: Optional[str] = None
    sourceRow: str


class WorkerTaskBatchResponse(BaseModel):
    tasks: List[WorkerTaskResponse]
