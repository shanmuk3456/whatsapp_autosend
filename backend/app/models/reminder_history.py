from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class ReminderHistory(Base):
    __tablename__ = "reminder_history"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id", ondelete="SET NULL"), nullable=True)
    recipient_id = Column(Integer, ForeignKey("campaign_recipients.id", ondelete="SET NULL"), nullable=True)
    queue_id = Column(Integer, ForeignKey("queue.id", ondelete="SET NULL"), nullable=True)
    recipient_name = Column(String, nullable=False)
    phone_number = Column(String, nullable=False)
    reminder_number = Column(Integer, nullable=False)
    execution_time = Column(DateTime, default=datetime.utcnow, nullable=False)
    completion_time = Column(DateTime, nullable=True)
    status = Column(String, default="Pending", nullable=False) # Pending, Waiting, Dispatching, Paid, Completed, Failed, Cancelled
    
    # Worker information
    worker = Column(String, nullable=True) # Worker User-Agent/details
    worker_id = Column(String, nullable=True)
    device_id = Column(String, nullable=True)
    android_version = Column(String, nullable=True)
    app_version = Column(String, nullable=True)
    
    worker_result = Column(String, nullable=True)
    failure_reason = Column(String, nullable=True)

    # Relationships
    campaign = relationship("Campaign")
    queue = relationship("Queue")
    recipient = relationship("CampaignRecipient")
