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

    # Campaign extensions
    campaignName: Optional[str] = None
    campaignStatus: Optional[str] = None
    totalPanchayats: Optional[int] = None
    completedPanchayats: Optional[int] = None
    pendingPanchayats: Optional[int] = None
    reminderCount: Optional[int] = None
    lastReminderSent: Optional[str] = None
    nextReminderTime: Optional[str] = None
    remainingTime: Optional[str] = None
    automaticSchedulerStatus: Optional[str] = None
