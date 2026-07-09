from pydantic import BaseModel
from datetime import datetime
from typing import Optional

class SystemSettingsBase(BaseModel):
    backend_url: str
    polling_interval: int
    queue_gen_interval: Optional[int] = 6
    reminder_interval_hours: Optional[int] = 6
    max_reminder_count: Optional[int] = 4
    enable_automatic_repeat: Optional[bool] = True
    stop_after_payment: Optional[bool] = True
    auto_disable_completed_campaign: Optional[bool] = True

class SystemSettingsCreate(SystemSettingsBase):
    pass

class SystemSettingsResponse(SystemSettingsBase):
    id: int
    app_version: str

    class Config:
        from_attributes = True

class GoogleSheetConfigurationBase(BaseModel):
    spreadsheet_url: str

class GoogleSheetConfigurationUpdate(GoogleSheetConfigurationBase):
    sheet_name: Optional[str] = "Sheet1"

class GoogleSheetConfigurationResponse(GoogleSheetConfigurationBase):
    id: int
    sheet_name: str
    status: str
    last_checked: datetime

    class Config:
        from_attributes = True
