from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional

class CampaignBase(BaseModel):
    campaign_code: Optional[str] = None
    campaign_name: str
    campaign_type: Optional[str] = "Library Cess"
    description: Optional[str] = None
    google_sheet_config_id: Optional[int] = None
    excel_file_id: Optional[int] = None
    voice_file_id: Optional[int] = None
    reminder_interval_value: int = 6
    reminder_interval_unit: str = "Hours"
    max_reminders: int = 4
    scheduler_enabled: bool = False

class CampaignCreate(CampaignBase):
    pass

class CampaignUpdate(BaseModel):
    campaign_name: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    google_sheet_config_id: Optional[int] = None
    excel_file_id: Optional[int] = None
    voice_file_id: Optional[int] = None
    reminder_interval_value: Optional[int] = None
    reminder_interval_unit: Optional[str] = None
    max_reminders: Optional[int] = None
    scheduler_enabled: Optional[bool] = None

class CampaignResponse(CampaignBase):
    id: int
    status: str
    total_panchayats: int
    pending_panchayats: int
    completed_panchayats: int
    failed_panchayats: int
    success_rate: float
    average_completion_time: float
    campaign_health: str
    last_scheduler_run: Optional[datetime] = None
    last_successful_scheduler_run: Optional[datetime] = None
    last_sheet_sync: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class CampaignSummaryResponse(BaseModel):
    details: CampaignResponse
    statistics: dict
    queue_summary: dict
    history_summary: List[dict]
    recent_logs: List[dict]
