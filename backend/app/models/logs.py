from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class Logs(Base):
    __tablename__ = "logs"

    id = Column(Integer, primary_key=True, index=True)
    recipient_name = Column(String, nullable=False)
    phone_number = Column(String, nullable=False)
    status = Column(String, nullable=False) # sent, failed, info
    time_utc = Column(DateTime, default=datetime.utcnow)
    event_type = Column(String, nullable=False) # Sheet Sync, Manual Queue, Cron Job
    details = Column(Text, nullable=True)
    
    queue_id = Column(Integer, ForeignKey("queue.id"), nullable=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=True)

    # Relationships
    campaign = relationship("Campaign")
