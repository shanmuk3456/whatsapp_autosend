# Informer

Format-independent Panchayat completion checking and dispatch dashboard built with **React + TypeScript + Vite** and **FastAPI**.

Informer cross-references a Master Secretary Directory Excel file against progress spreadsheets (Excel `.xlsx`/`.xls` or public Google Sheets) to identify **missing** and **incomplete** Panchayats and serve their secretary contact details (`Panchayat Secretary Name`, `Panchayat Name`, `Mobile Number`) to the **Reporter** Android mobile application.

---

## Features

- **Format-Independent Panchayat Identifier Detection**
  - Automatically detects any supported Panchayat/location header regardless of case, spacing, or column position:
    - `GP Name`
    - `Gram Panchayat Name`
    - `Village Name`
    - `Mandal Name`
    - `Panchayat Name`
    - `Name of the Gram Panchayat` (legacy format)
  - Returns a clear validation error if no recognizable identifier column is found.
- **Master Secretary Directory Matching**
  - Parses Secretary Directory Excel files using header aliases for `Panchayat Name`, `Panchayat Secretary Name`, and `Mobile Number`.
  - Normalizes Panchayat names (case-insensitive, trims whitespace, collapses repeated spaces, ignores harmless punctuation) without false-matching unrelated Panchayats.
- **Flexible Progress Spreadsheet Processing**
  - Supports both **Google Sheets** (CSV export) and **Excel** (`.xlsx`/`.xls` via `python-calamine`).
  - Inspects actual completion/status/balance columns dynamically without requiring a fixed template.
  - Handles duplicate column headers by column position.
  - Flags both **missing** Panchayats (present in directory, absent from progress sheet) and **incomplete** Panchayats (present with blank or pending fields).
- **Live Preview & Fresh Queue Replacement**
  - Live Google Sheet preview (`/api/admin/sheet/preview`) and direct Excel progress checking (`/api/admin/progress/check`).
  - Every update replaces earlier queue records cleanly so no stale `pending` or `processing` rows accumulate.
- **Reporter Mobile API**
  - Serves current attention-required records on `GET /api/worker/tasks` with `panchayatSecretaryName`, `panchayatName`, `mobileNumber`, `completionStatus`, and `sourceRow`.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router
- **Backend:** FastAPI, SQLAlchemy, SQLite, Pandas, OpenPyXL, `python-calamine`, HTTPX, Pydantic Settings
- **Deployment:** Vercel (frontend SPA with `vercel.json` rewrites) + Render (FastAPI backend)

---

## Project Structure

```text
informer_wapp/
├── backend/
│   ├── app/
│   │   ├── models/          # SQLAlchemy models (Queue, Campaign, ExcelFiles, etc.)
│   │   ├── routers/         # API routes (admin, campaigns, worker, health)
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── services/        # excel_processor.py & sheet_processor.py
│   │   ├── utils/           # campaign_utils.py & worker_tracker.py
│   │   ├── config.py        # Settings & environment configuration
│   │   ├── database.py      # SQLite engine & schema column migration helper
│   │   └── main.py          # FastAPI app & background scheduler lifespan
│   ├── requirements.txt
│   └── test_format_independent.py
├── src/
│   ├── components/          # Shared UI components & ErrorBoundary
│   ├── contexts/            # AppContext state & polling
│   ├── layouts/             # DashboardLayout
│   ├── pages/               # Dashboard, Campaigns, GoogleSheet, ExcelContacts, Queue, Logs, Settings
│   ├── services/            # api.ts fetch client
│   └── types/               # TypeScript interfaces
├── package.json
├── vite.config.ts
└── vercel.json              # SPA rewrite rule for React Router on Vercel
```

---

## Getting Started

### Prerequisites

- **Node.js** 18+ and **npm**
- **Python** 3.11+ (tested with Python 3.13)

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependencies and start the API server:

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Interactive API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend Setup

From the repository root:

```bash
npm install
npm run dev
```

To point the frontend to a local backend instead of the default Render URL, create a `.env` file in the root directory:

```env
VITE_API_BASE_URL=http://localhost:8000
```

---

## Environment Variables

### Backend (`backend/.env`, optional)

| Variable | Default | Description |
| --- | --- | --- |
| `API_KEY` | `SECRET_TOKEN_123` | Value expected in the `X-API-KEY` header |
| `DATABASE_URL` | `sqlite:///./data/database.db` | SQLAlchemy database connection URL |

### Frontend (`.env`, optional)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `https://whatsapp-autosend-backend.onrender.com` | Backend API base URL |

---

## Key API Endpoints

All `/api/admin/*` write endpoints and `/api/worker/*` endpoints require the `X-API-KEY` header.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Backend and worker connection health |
| `POST` | `/api/admin/excel/upload` | Upload Master Secretary Directory (`.xlsx` / `.xls`) |
| `GET` | `/api/admin/excel/contacts` | List parsed contacts from the active directory |
| `POST` | `/api/admin/progress/check` | Check an uploaded Excel progress file against the active directory (`?queue=true` to update queue) |
| `POST` | `/api/admin/sheet/configure` | Validate and save a public Google Sheet URL |
| `GET` | `/api/admin/sheet/preview` | Fetch live parsed rows from the configured Google Sheet |
| `POST` | `/api/admin/queue/generate` | Run completion check and replace queue with attention-required records |
| `GET` | `/api/admin/queue` | List current queued records |
| `GET` | `/api/worker/tasks` | Retrieve current attention-required tasks for the Reporter Android app |

---

## Testing & Verification

### Backend Tests

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest test_format_independent.py -v
```

### Frontend Production Build

```bash
npm run build
```

---

## Deployment Notes

- **Vercel (Frontend):** Leave **Root Directory** as `.` (repository root), **Build Command** as `npm run build`, and **Output Directory** as `dist`. [vercel.json](vercel.json) handles SPA route rewrites on page reload.
- **Render (Backend):** Run `uvicorn app.main:app --host 0.0.0.0 --port $PORT` inside `backend/`. After a fresh deploy on ephemeral storage, re-upload the Master Secretary Directory Excel file via the **Excel Contacts** page.
