from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class Queue(Base):
    __tablename__ = "queue"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    secretary_name = Column(String, nullable=True)
    completion_status = Column(String, nullable=True) # missing, incomplete, completed
    status = Column(String, default="pending", nullable=False) # pending, processing, sent, failed, skipped
    source_row = Column(String, nullable=False)
    sheet_name = Column(String, nullable=False)
    
    voice_file_id = Column(Integer, ForeignKey("voice_files.id"), nullable=True)
    excel_file_id = Column(Integer, ForeignKey("excel_files.id"), nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Extended campaign fields
    reminder_count = Column(Integer, default=0, nullable=False)
    last_reminder_sent = Column(DateTime, nullable=True)
    next_reminder_time = Column(DateTime, nullable=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=True)
    campaign_status = Column(String, default="active", nullable=False)
    payment_status = Column(String, default="pending", nullable=False)
    max_reminder_count = Column(Integer, default=4, nullable=False)
    reminder_interval = Column(Integer, default=6, nullable=False)
    completed_time = Column(DateTime, nullable=True)
    stopped_by = Column(String, nullable=True)

    # Relationships
    voice_file = relationship("VoiceFiles")
    excel_file = relationship("ExcelFiles")
    campaign = relationship("Campaign")
