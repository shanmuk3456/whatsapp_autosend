import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime, timedelta
from app.database import engine, Base, SessionLocal, ensure_schema_columns
from app.models.settings import SystemSettings, GoogleSheetConfiguration
from app.models.files import ExcelFiles, VoiceFiles
from app.models.queue import Queue
from app.models.logs import Logs
from app.models.campaign import Campaign
from app.models.reminder_history import ReminderHistory
from app.routers import health, admin, worker, campaigns
from app.services.sheet_processor import SheetProcessor, parse_balance
from app.utils.campaign_utils import update_campaign_stats, execute_campaign_scheduler_cycle

async def auto_queue_scheduler():
    """
    Background loop checking active campaigns and running scheduler cycles based on SystemSettings frequency.
    """
    await asyncio.sleep(10)
    while True:
        db = SessionLocal()
        sleep_minutes = 5
        try:
            settings_row = db.query(SystemSettings).first()
            if settings_row and settings_row.scheduler_frequency_minutes:
                sleep_minutes = settings_row.scheduler_frequency_minutes

            # Retrieve active campaigns
            active_states = ["Running", "Waiting", "GeneratingQueue", "Dispatching", "CheckingPayments"]
            active_campaigns = db.query(Campaign).filter(Campaign.status.in_(active_states)).all()
            
            for campaign in active_campaigns:
                try:
                    await execute_campaign_scheduler_cycle(campaign.id, db)
                except Exception as ex:
                    print(f"Failed scheduler cycle run for Campaign ID {campaign.id}: {ex}")
                    
        except Exception as e:
            print(f"Error in background scheduler loop: {e}")
        finally:
            db.close()
            
        await asyncio.sleep(sleep_minutes * 60)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup Database Schema Generation
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    
    # Seed default settings if not exists
    db = SessionLocal()
    try:
        existing_settings = db.query(SystemSettings).first()
        if not existing_settings:
            default_settings = SystemSettings(
                backend_url="https://whatsapp-autosend-backend.onrender.com",
                polling_interval=15,
                app_version="v2.4.1 (Stable Release)",
                queue_gen_interval=6,
                reminder_interval_hours=6,
                max_reminder_count=4,
                enable_automatic_repeat=True,
                stop_after_payment=True,
                auto_disable_completed_campaign=True,
                scheduler_frequency_minutes=5
            )
            db.add(default_settings)
        else:
            if existing_settings.scheduler_frequency_minutes is None:
                existing_settings.scheduler_frequency_minutes = 5
            
        if not db.query(GoogleSheetConfiguration).first():
            default_sheet = GoogleSheetConfiguration(
                spreadsheet_url="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit",
                sheet_name="Sheet1",
                status="disconnected"
            )
            db.add(default_sheet)
            
        # Remove any stale 'processing' rows from earlier versions
        db.query(Queue).filter(Queue.status == "processing").delete()
        db.commit()
    except Exception as e:
        print("Failed to seed initial configs:", e)
    finally:
        db.close()
        
    # Start background scheduler task
    scheduler_task = asyncio.create_task(auto_queue_scheduler())
    
    yield
    
    # Cancel scheduler on shutdown
    scheduler_task.cancel()

app = FastAPI(
    title="WhatsApp Reminder System - Backend API",
    description="The centralized FastAPI backend coordinator for the WhatsApp Reminder System",
    version="2.4.1",
    lifespan=lifespan
)

# Apply CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow development domains
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Routers
app.include_router(health.router)
app.include_router(admin.router)
app.include_router(worker.router)
app.include_router(campaigns.router)

@app.get("/")
def read_root():
    return {
        "message": "WhatsApp Reminder System Backend API is active",
        "docs_url": "/docs"
    }
