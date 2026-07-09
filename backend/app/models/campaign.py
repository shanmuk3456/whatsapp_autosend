from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, Float
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class Campaign(Base):
    __tablename__ = "campaigns"

    id = Column(Integer, primary_key=True, index=True)
    campaign_code = Column(String, unique=True, index=True, nullable=False)
    campaign_name = Column(String, nullable=False)
    campaign_type = Column(String, nullable=False)
    description = Column(String, nullable=True)
    status = Column(String, default="Draft", nullable=False) # Draft, Running, Paused, Completed, Cancelled
    
    google_sheet_config_id = Column(Integer, ForeignKey("google_sheet_configuration.id"), nullable=True)
    excel_file_id = Column(Integer, ForeignKey("excel_files.id"), nullable=True)
    voice_file_id = Column(Integer, ForeignKey("voice_files.id"), nullable=True)
    
    reminder_interval_value = Column(Integer, default=6, nullable=False)
    reminder_interval_unit = Column(String, default="Hours", nullable=False) # Hours, Days, Minutes
    max_reminders = Column(Integer, default=4, nullable=False)
    scheduler_enabled = Column(Boolean, default=False, nullable=False)
    
    total_panchayats = Column(Integer, default=0, nullable=False)
    pending_panchayats = Column(Integer, default=0, nullable=False)
    completed_panchayats = Column(Integer, default=0, nullable=False)
    failed_panchayats = Column(Integer, default=0, nullable=False)
    success_rate = Column(Float, default=0.0, nullable=False)
    average_completion_time = Column(Float, default=0.0, nullable=False) # In seconds
    campaign_health = Column(String, default="Healthy", nullable=False)
    
    last_scheduler_run = Column(DateTime, nullable=True)
    last_successful_scheduler_run = Column(DateTime, nullable=True)
    last_sheet_sync = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)

    # Relationships
    google_sheet_config = relationship("GoogleSheetConfiguration")
    excel_file = relationship("ExcelFiles")
    voice_file = relationship("VoiceFiles")
