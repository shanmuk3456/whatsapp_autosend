from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class CampaignRecipient(Base):
    __tablename__ = "campaign_recipients"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False)
    recipient_name = Column(String, nullable=False)
    secretary_name = Column(String, nullable=True)
    phone_number = Column(String, nullable=False)
    completion_status = Column(String, nullable=True) # missing, incomplete, completed
    status = Column(String, default="Pending", nullable=False) # Pending, Waiting, Dispatching, Paid, Completed, Failed, Cancelled
    last_reminder_number = Column(Integer, default=0, nullable=False)
    last_reminder_time = Column(DateTime, nullable=True)
    next_reminder_time = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    campaign = relationship("Campaign")
