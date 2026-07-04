import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    API_KEY: str = "SECRET_TOKEN_123"
    DATABASE_URL: str = "sqlite:///./data/database.db"
    
    UPLOAD_EXCEL_DIR: str = "./data/uploads/excel"
    UPLOAD_VOICE_DIR: str = "./data/uploads/voice"
    TEMP_DIR: str = "./data/temp"
    
    # Auto-generation queue runs interval (in hours)
    AUTO_GEN_INTERVAL_HOURS: int = 6

    # Configurable business columns for Cess Government spreadsheets
    GRAM_PANCHAYAT_NAME_COLUMN: str = "Name of the Gram Panchayat"
    BALANCE_AMOUNT_COLUMN: str = "Balance amount to be remitted Rs."
    SECRETARY_NAME_COLUMN: str = "Name of the Gram Panchayat"
    SECRETARY_PHONE_COLUMN: str = "Panchayat Secretary Mobile Number"

    class Config:
        env_file = ".env"

settings = Settings()

# Ensure directories exist
os.makedirs(settings.UPLOAD_EXCEL_DIR, exist_ok=True)
os.makedirs(settings.UPLOAD_VOICE_DIR, exist_ok=True)
os.makedirs(settings.TEMP_DIR, exist_ok=True)
os.makedirs("./data", exist_ok=True)
