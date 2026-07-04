from pydantic import BaseModel
from typing import Optional

class DashboardSummaryResponse(BaseModel):
    backendStatus: str
    workerStatus: str
    queueCount: int
    messagesSentToday: int
    failedMessages: int
    currentVoice: Optional[str] = None
    currentGoogleSheet: Optional[str] = None
    lastQueueGeneration: Optional[str] = None
