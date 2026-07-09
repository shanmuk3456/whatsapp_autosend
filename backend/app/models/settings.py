from sqlalchemy import Column, Integer, String, DateTime, Boolean
from datetime import datetime
from app.database import Base

class SystemSettings(Base):
    __tablename__ = "settings"

    id = Column(Integer, primary_key=True, index=True)
    backend_url = Column(String, nullable=False, default="https://whatsappautosend-production.up.railway.app")
    polling_interval = Column(Integer, nullable=False, default=15)
    app_version = Column(String, nullable=False, default="v2.4.1 (Stable Release)")
    queue_gen_interval = Column(Integer, nullable=False, default=6)

    # Configurable Campaign settings
    reminder_interval_hours = Column(Integer, nullable=False, default=6)
    max_reminder_count = Column(Integer, nullable=False, default=4)
    enable_automatic_repeat = Column(Boolean, nullable=False, default=True)
    stop_after_payment = Column(Boolean, nullable=False, default=True)
    auto_disable_completed_campaign = Column(Boolean, nullable=False, default=True)
    scheduler_frequency_minutes = Column(Integer, nullable=False, default=5)

class GoogleSheetConfiguration(Base):
    __tablename__ = "google_sheet_configuration"

    id = Column(Integer, primary_key=True, index=True)
    spreadsheet_url = Column(String, nullable=False)
    sheet_name = Column(String, nullable=False, default="Sheet1")
    status = Column(String, nullable=False, default="disconnected")
    last_checked = Column(DateTime, default=datetime.utcnow)
