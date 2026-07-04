from sqlalchemy import Column, Integer, String, DateTime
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
