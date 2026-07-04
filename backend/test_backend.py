import pytest
import os
import shutil
import pandas as pd
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, patch

# Configure testing database environment variable before importing database modules
os.environ["DATABASE_URL"] = "sqlite:///./data/test_database.db"

import app.main
from app.database import Base, engine, SessionLocal
from app.config import settings
import app.models
from sqlalchemy import inspect

client = TestClient(app.main.app)

@pytest.fixture(scope="module", autouse=True)
def setup_db():
    # Setup test directories
    os.makedirs("./data", exist_ok=True)
    os.makedirs(settings.UPLOAD_EXCEL_DIR, exist_ok=True)
    os.makedirs(settings.UPLOAD_VOICE_DIR, exist_ok=True)
    
    # Initialize DB schemas
    Base.metadata.create_all(bind=engine)
    print("Test Database Tables created:", inspect(engine).get_table_names())
    
    yield
    
    # Tear down database
    Base.metadata.drop_all(bind=engine)
    engine.dispose() # Close active connections to release lock
    if os.path.exists("./data/test_database.db"):
        try:
            os.remove("./data/test_database.db")
        except Exception as e:
            print("Failed to remove test database:", e)
    # Clean uploads
    shutil.rmtree("./data/uploads", ignore_errors=True)

def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["backendStatus"] == "online"
    assert "currentTime" in data
    assert data["connectedDeviceName"] == "Pixel 7 Pro"

def test_excel_upload():
    # Create mock excel file dynamically with Government columns
    df = pd.DataFrame({
        "Name of the Gram Panchayat": ["Komali", "Chinthalapalem", "Anaparthi"],
        "Panchayat Secretary Mobile Number": ["+919848012345", "+919492857123", "invalid-phone"]
    })
    filepath = "./mock_contacts.xlsx"
    df.to_excel(filepath, index=False)
    
    headers = {"X-API-KEY": settings.API_KEY}
    with open(filepath, "rb") as f:
        response = client.post(
            "/api/admin/excel/upload",
            files={"file": ("mock_contacts.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=headers
        )
        
    os.remove(filepath)
    assert response.status_code == 200
    data = response.json()
    assert data["filename"] == "mock_contacts.xlsx"
    assert data["totalContacts"] == 3 # contains 3 contacts mappings

def test_voice_upload():
    headers = {"X-API-KEY": settings.API_KEY}
    response = client.post(
        "/api/admin/voice/upload",
        files={"file": ("reminder.mp3", b"dummy audio content", "audio/mpeg")},
        headers=headers
    )
    assert response.status_code == 200
    data = response.json()
    assert data["filename"] == "reminder.mp3"
    assert data["duration"] == "01:45"
    assert data["status"] == "live"

@pytest.mark.asyncio
@patch("httpx.AsyncClient.get")
async def test_sheet_configure_and_generation(mock_get):
    headers = {"X-API-KEY": settings.API_KEY}
    
    # Mock Google Sheets CSV output for Gram Panchayat Library Cess
    # Headers: Name of the Gram Panchayat, Balance amount to be remitted Rs., Remarks
    mock_csv_content = (
        "Name of the Gram Panchayat,Balance amount to be remitted Rs.,Remarks\n"
        "Komali,1,250,Pending remittance\n"       # valid GP name, balance > 0 -> queue
        "Chinthalapalem,-,Blank balance\n"       # valid GP name, balance blank -> queue
        "Anaparthi,0.00,No balance\n"              # valid GP name, balance = 0 -> skip
        "Unlisted,381.52,Missing secretary\n"      # unmatched GP name -> skip (UNKNOWN)
        "Komali.,150,Duplicate phone\n"            # normalized Komali. -> komali (duplicate phone -> skipped)
    )
    
    mock_response = AsyncMock()
    mock_response.status_code = 200
    mock_response.text = mock_csv_content
    mock_get.return_value = mock_response
    
    # Configure Sheet URL
    config_response = client.post(
        "/api/admin/sheet/configure",
        json={"spreadsheet_url": "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5/edit", "sheet_name": "Sheet1"},
        headers=headers
    )
    assert config_response.status_code == 200
    
    # Generate Queue
    gen_response = client.post(
        "/api/admin/queue/generate",
        headers=headers
    )
    assert gen_response.status_code == 200
    data = gen_response.json()
    assert data["status"] == "success"
    # Komali and Chinthalapalem added successfully (2 pending items)
    # Anaparthi (skip from queue), Unlisted (skipped in queue), Komali duplicate (skipped in queue) -> 3 skipped/failed rows
    assert data["addedToQueue"] == 2
    assert data["skippedRows"] == 3

def test_admin_queue():
    response = client.get("/api/admin/queue")
    assert response.status_code == 200
    queue = response.json()
    assert len(queue) == 4 # 2 pending, 2 skipped (Anaparthi was skipped from insertion)
    
    pending_items = [q for q in queue if q["status"] == "pending"]
    assert len(pending_items) == 2
    
    skipped_items = [q for q in queue if q["status"] == "skipped"]
    assert len(skipped_items) == 2

def test_worker_tasks():
    headers = {"X-API-KEY": settings.API_KEY}
    response = client.get("/api/worker/tasks", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "tasks" in data
    assert len(data["tasks"]) == 2 # 2 pending tasks returned
    
    task1 = data["tasks"][0]
    assert task1["name"] in ["Komali", "Chinthalapalem"]
    assert task1["voiceFileDownloadUrl"] == "/api/worker/voice/active"

def test_worker_report_logs():
    headers = {"X-API-KEY": settings.API_KEY}
    
    # Fetch tasks to get IDs
    queue_items = client.get("/api/admin/queue").json()
    processing_items = [q for q in queue_items if q["status"] == "processing"]
    assert len(processing_items) == 2
    
    target_id = processing_items[0]["id"]
    
    # Report Sent
    report_response = client.post(
        "/api/worker/logs/report",
        json={"queueId": target_id, "status": "sent", "details": "WhatsApp Dispatch Successful"},
        headers=headers
    )
    assert report_response.status_code == 200
    
    # Check Logs endpoint
    logs_response = client.get("/api/admin/logs")
    assert logs_response.status_code == 200
    logs_data = logs_response.json()
    assert logs_data["totalEntries"] > 0
    
    # First log detail is recorded
    latest_log = logs_data["data"][0]
    assert latest_log["status"] in ["sent", "failed"]

def test_dashboard_summary():
    response = client.get("/api/admin/dashboard")
    assert response.status_code == 200
    data = response.json()
    assert data["backendStatus"] == "online"
    assert data["messagesSentToday"] == 1 # 1 successfully sent reported in previous test case
    assert data["currentVoice"] == "reminder.mp3"
    assert data["currentGoogleSheet"] == "Sheet1"

def test_clear_queue():
    headers = {"X-API-KEY": settings.API_KEY}
    response = client.delete("/api/admin/queue", headers=headers)
    assert response.status_code == 200
    
    # Queue is now empty
    q_response = client.get("/api/admin/queue")
    assert len(q_response.json()) == 0
