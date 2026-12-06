import os
import shutil
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, patch

os.environ["DATABASE_URL"] = "sqlite:///./data/test_format_independent.db"

import app.main  # noqa: E402
from app.database import Base, engine, ensure_schema_columns  # noqa: E402
from app.config import settings  # noqa: E402
from app.services.excel_processor import ExcelProcessor  # noqa: E402
from app.services.sheet_processor import SheetProcessor, match_directory_with_progress  # noqa: E402

client = TestClient(app.main.app)
HEADERS = {"X-API-KEY": settings.API_KEY}


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    os.makedirs("./data", exist_ok=True)
    os.makedirs(settings.UPLOAD_EXCEL_DIR, exist_ok=True)
    os.makedirs(settings.UPLOAD_VOICE_DIR, exist_ok=True)
    os.makedirs(settings.TEMP_DIR, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    for p in ("./data/test_format_independent.db",):
        if os.path.exists(p):
            try:
                os.remove(p)
            except OSError:
                pass
    shutil.rmtree("./data/uploads", ignore_errors=True)


def _write_excel(path: str, columns, rows):
    df = pd.DataFrame(rows, columns=columns)
    df.to_excel(path, index=False)
    return path


def _write_master_directory(path: str):
    return _write_excel(
        path,
        ["Panchayat Name", "Panchayat Secretary Name", "Mobile Number"],
        [
            ["Komali", "Ramesh Kumar", "+919848012345"],
            ["Chinthalapalem", "Sita Devi", "+919492857123"],
            ["Anaparthi", "Venkat Rao", "+919849011122"],
            ["Ramapuram", "Lakshmi Narayana", "+919849033344"],
        ],
    )


@pytest.mark.parametrize(
    "header_variant",
    [
        "  gp name ",
        "Gram Panchayat Name",
        "VILLAGE NAME",
        "Mandal   Name",
        "Panchayat Name",
    ],
)
def test_panchayat_identifier_variants_excel(tmp_path, header_variant):
    master_path = _write_master_directory(str(tmp_path / "master.xlsx"))
    progress_path = _write_excel(
        str(tmp_path / "progress.xlsx"),
        ["S.No", "Submission Status", header_variant],
        [
            [1, "Completed", "Komali"],
            [2, "Pending", "Chinthalapalem"],
            [3, "Completed", "Anaparthi"],
        ],
    )

    directory, total, _ = ExcelProcessor.load_secretary_directory(master_path)
    assert total == 4

    progress_rows = SheetProcessor.parse_excel(progress_path)
    assert len(progress_rows) == 3

    result = match_directory_with_progress(directory, progress_rows)
    by_name = {item["panchayat_name"]: item for item in result["attention_required"]}

    # Chinthalapalem is incomplete, Ramapuram is missing
    assert set(by_name.keys()) == {"Chinthalapalem", "Ramapuram"}
    assert by_name["Chinthalapalem"]["completion_status"] == "incomplete"
    assert by_name["Chinthalapalem"]["panchayat_secretary_name"] == "Sita Devi"
    assert by_name["Chinthalapalem"]["mobile_number"] == "+919492857123"
    assert "Submission Status" in by_name["Chinthalapalem"]["missing_fields"]

    assert by_name["Ramapuram"]["completion_status"] == "missing"
    assert by_name["Ramapuram"]["panchayat_secretary_name"] == "Lakshmi Narayana"
    assert by_name["Ramapuram"]["mobile_number"] == "+919849033344"


def test_missing_panchayat_identifier_raises_validation_error(tmp_path):
    bad_path = _write_excel(
        str(tmp_path / "bad.xlsx"),
        ["District", "Status", "Remarks"],
        [["East Godavari", "Pending", "None"]],
    )
    with pytest.raises(ValueError, match="Could not detect a Panchayat identifier column"):
        SheetProcessor.parse_excel(bad_path)


def test_normalization_and_no_false_matches(tmp_path):
    master_path = _write_master_directory(str(tmp_path / "master.xlsx"))
    progress_path = _write_excel(
        str(tmp_path / "progress.xlsx"),
        ["GP Name", "Report Submitted", "Verification"],
        [
            ["  komali.  ", "Yes", "Approved"],
            ["CHINTHALA-PALEM", "Yes", "Approved"],  # Wait: Chinthalapalem vs Chinthala-palem
            ["Ramapuram East", "Yes", "Approved"],   # Unrelated Panchayat must NOT match Ramapuram
        ],
    )
    directory, _, _ = ExcelProcessor.load_secretary_directory(master_path)
    progress_rows = SheetProcessor.parse_excel(progress_path)
    result = match_directory_with_progress(directory, progress_rows)

    completed_names = {item["panchayat_name"] for item in result["completed"]}
    attention_names = {item["panchayat_name"] for item in result["attention_required"]}

    assert "Komali" in completed_names
    assert "Ramapuram" in attention_names  # "Ramapuram East" did NOT falsely match "Ramapuram"


def test_repeated_column_headers_by_position(tmp_path):
    master_path = _write_master_directory(str(tmp_path / "master.xlsx"))
    # Write raw Excel with repeated "Status" header using openpyxl via pandas header=None
    raw_df = pd.DataFrame(
        [
            ["Panchayat Name", "Status", "Status", "Remarks"],
            ["Komali", "Completed", "Completed", "OK"],
            ["Chinthalapalem", "Completed", "", "Second status missing"],
            ["Anaparthi", "Pending", "Completed", "First status pending"],
            ["Ramapuram", "Completed", "Completed", "OK"],
        ]
    )
    progress_path = str(tmp_path / "repeated_headers.xlsx")
    raw_df.to_excel(progress_path, index=False, header=False)

    directory, _, _ = ExcelProcessor.load_secretary_directory(master_path)
    progress_rows = SheetProcessor.parse_excel(progress_path)
    result = match_directory_with_progress(directory, progress_rows)

    by_name = {item["panchayat_name"]: item for item in result["attention_required"]}
    assert set(by_name.keys()) == {"Chinthalapalem", "Anaparthi"}
    assert by_name["Chinthalapalem"]["missing_fields"] == ["Status (col 3)"]
    assert by_name["Anaparthi"]["missing_fields"] == ["Status (col 2)"]


@pytest.mark.asyncio
@patch("httpx.AsyncClient.get")
async def test_api_end_to_end_with_reporter_tasks(mock_get, tmp_path):
    master_path = _write_master_directory(str(tmp_path / "master.xlsx"))

    with open(master_path, "rb") as f:
        r_excel = client.post(
            "/api/admin/excel/upload",
            files={"file": ("master.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=HEADERS,
        )
    assert r_excel.status_code == 200

    r_voice = client.post(
        "/api/admin/voice/upload",
        files={"file": ("reminder.mp3", b"dummy audio", "audio/mpeg")},
        headers=HEADERS,
    )
    assert r_voice.status_code == 200

    # Mock Google Sheet with "Village Name" (no Balance column at all!)
    mock_csv = (
        "Village Name,Progress Status,Monthly Report\n"
        "Komali,Completed,Submitted\n"
        "Chinthalapalem,Pending,\n"
        "Anaparthi,Completed,Submitted\n"
        # Ramapuram is missing from the sheet
    )
    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.text = mock_csv
    mock_get.return_value = mock_resp

    r_sheet = client.post(
        "/api/admin/sheet/configure",
        json={"spreadsheet_url": "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5/edit", "sheet_name": "Sheet1"},
        headers=HEADERS,
    )
    assert r_sheet.status_code == 200

    # Test /api/admin/progress/check with an Excel progress file
    progress_excel = _write_excel(
        str(tmp_path / "progress_check.xlsx"),
        ["Mandal Name", "Work Status"],
        [
            ["Komali", "Done"],
            ["Anaparthi", "Done"],
            ["Chinthalapalem", ""],
        ],
    )
    with open(progress_excel, "rb") as f:
        r_check = client.post(
            "/api/admin/progress/check",
            files={"file": ("progress_check.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=HEADERS,
        )
    assert r_check.status_code == 200
    check_data = r_check.json()
    assert check_data["counts"]["missing"] == 1
    assert check_data["counts"]["incomplete"] == 1
    assert check_data["counts"]["completed"] == 2

    # Create and run campaign so queue is populated for Reporter
    r_camp = client.post(
        "/api/admin/campaigns",
        json={
            "campaign_name": "Format Independent Test",
            "reminder_interval_value": 6,
            "reminder_interval_unit": "hours",
            "max_reminders": 3,
        },
        headers=HEADERS,
    )
    assert r_camp.status_code == 200
    camp_id = r_camp.json()["id"]

    r_run = client.post(f"/api/admin/campaigns/{camp_id}/run-now", headers=HEADERS)
    assert r_run.status_code == 200

    # Reporter Android app fetches tasks from /api/worker/tasks
    r_tasks = client.get("/api/worker/tasks", headers=HEADERS)
    assert r_tasks.status_code == 200
    tasks = r_tasks.json()["tasks"]
    assert len(tasks) == 2

    by_gp = {t["panchayatName"]: t for t in tasks}
    assert set(by_gp.keys()) == {"Chinthalapalem", "Ramapuram"}
    assert by_gp["Chinthalapalem"]["panchayatSecretaryName"] == "Sita Devi"
    assert by_gp["Chinthalapalem"]["mobileNumber"] == "+919492857123"
    assert by_gp["Chinthalapalem"]["completionStatus"] == "incomplete"

    assert by_gp["Ramapuram"]["panchayatSecretaryName"] == "Lakshmi Narayana"
    assert by_gp["Ramapuram"]["mobileNumber"] == "+919849033344"
    assert by_gp["Ramapuram"]["completionStatus"] == "missing"


def test_no_voice_required_and_progress_check_queues_for_mobile(tmp_path):
    client.delete("/api/admin/queue", headers=HEADERS)
    progress_excel = _write_excel(
        str(tmp_path / "mobile_queue_progress.xlsx"),
        ["GP Name", "Submission Status"],
        [
            ["Komali", "Completed"],
            ["Anaparthi", "Pending"],
        ],
    )
    with open(progress_excel, "rb") as f:
        r_check = client.post(
            "/api/admin/progress/check?queue=true",
            files={"file": ("mobile_queue_progress.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=HEADERS,
        )
    assert r_check.status_code == 200
    data = r_check.json()
    assert data["queued_count"] >= 1

    r_tasks = client.get("/api/worker/tasks", headers=HEADERS)
    assert r_tasks.status_code == 200
    tasks = r_tasks.json()["tasks"]
    assert len(tasks) >= 1
    assert all("voiceFileDownloadUrl" not in t for t in tasks)

    # Reloading GET /api/worker/tasks still returns the current records
    r_reload = client.get("/api/worker/tasks", headers=HEADERS)
    assert r_reload.status_code == 200
    assert len(r_reload.json()["tasks"]) == len(tasks)

    # Uploading an updated progress file replaces earlier records cleanly
    updated_excel = _write_excel(
        str(tmp_path / "mobile_queue_updated.xlsx"),
        ["GP Name", "Submission Status"],
        [
            ["Komali", "Completed"],
            ["Anaparthi", "Completed"],
            ["Chinthalapalem", "Completed"],
            ["Ramapuram", "Completed"],
        ],
    )
    with open(updated_excel, "rb") as f:
        r_check2 = client.post(
            "/api/admin/progress/check?queue=true",
            files={"file": ("mobile_queue_updated.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=HEADERS,
        )
    assert r_check2.status_code == 200
    assert r_check2.json()["queued_count"] == 0
    assert client.get("/api/worker/tasks", headers=HEADERS).json()["tasks"] == []
