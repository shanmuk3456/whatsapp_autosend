from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class QueueGenerationHistory(Base):
    __tablename__ = "queue_generation_history"

    id = Column(Integer, primary_key=True, index=True)
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    generated_tasks = Column(Integer, nullable=False, default=0)
    failed_tasks = Column(Integer, nullable=False, default=0)
    trigger_type = Column(String, nullable=False) # automatic, manual
    status = Column(String, nullable=False) # success, failed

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
    campaign = relationship("Campaign")
