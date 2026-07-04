from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class Queue(Base):
    __tablename__ = "queue"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    status = Column(String, default="pending", nullable=False) # pending, processing, sent, failed, skipped
    source_row = Column(String, nullable=False)
    sheet_name = Column(String, nullable=False)
    
    voice_file_id = Column(Integer, ForeignKey("voice_files.id"), nullable=True)
    excel_file_id = Column(Integer, ForeignKey("excel_files.id"), nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    voice_file = relationship("VoiceFiles")
    excel_file = relationship("ExcelFiles")
