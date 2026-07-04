import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base, SessionLocal
from app.models.settings import SystemSettings, GoogleSheetConfiguration
from app.models.files import ExcelFiles, VoiceFiles
from app.routers import health, admin, worker
from app.services.queue_generator import QueueGenerator

async def auto_queue_scheduler():
    """
    Background loop to run automatic queue generation every configured interval
    """
    # Sleep to allow application bootstrap
    await asyncio.sleep(10)
    prereqs_missing_warned = False
    while True:
        db = SessionLocal()
        interval_hours = 6
        try:
            settings_row = db.query(SystemSettings).first()
            if settings_row and settings_row.queue_gen_interval:
                interval_hours = settings_row.queue_gen_interval
                
            # Verify prerequisites quietly first
            sheet_config = db.query(GoogleSheetConfiguration).first()
            active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
            active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
            
            if not sheet_config or not active_excel or not active_voice:
                if not prereqs_missing_warned:
                    print("Info: Automatic queue generation skipped quietly because prerequisite configurations are missing (Google Sheet, Excel, or Voice file not configured yet).")
                    prereqs_missing_warned = True
            else:
                prereqs_missing_warned = False
                print("Running automatic queue generation job...")
                await QueueGenerator.generate(db, trigger_type="automatic")
        except Exception as e:
            print(f"Automatic queue generation run failed: {str(e)}")
        finally:
            db.close()
            
        # Sleep for configured interval (seconds)
        await asyncio.sleep(interval_hours * 3600)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup Database Schema Generation
    Base.metadata.create_all(bind=engine)
    
    # Seed default settings if not exists
    db = SessionLocal()
    try:
        if not db.query(SystemSettings).first():
            default_settings = SystemSettings(
                backend_url="http://localhost:8000",
                polling_interval=15,
                app_version="v2.4.1 (Stable Release)",
                queue_gen_interval=6
            )
            db.add(default_settings)
            
        if not db.query(GoogleSheetConfiguration).first():
            default_sheet = GoogleSheetConfiguration(
                spreadsheet_url="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit",
                sheet_name="Sheet1",
                status="disconnected"
            )
            db.add(default_sheet)
            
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

@app.get("/")
def read_root():
    return {
        "message": "WhatsApp Reminder System Backend API is active",
        "docs_url": "/docs"
    }
