# WhatsApp Cess Reminder System - Backend Specification (Version 2)

This document serves as the single source of truth for the development of the **FastAPI Backend** of the Government Gram Panchayat Library Cess Reminder Automation System. It describes the overall architecture, folder structure, database schema, file storage rules, business workflows, REST API endpoints, security model, and future scalability considerations.

---

## 1. Overall Architecture

The system is designed as a Hub-and-Spoke architecture where the Backend acts as the centralized brain to coordinate Library Cess reminder operations. The system is split into three main nodes:

```
+--------------------------+
|  React Dashboard (Admin) |
+--------------------------+
             │
             │ (REST HTTP / JSON & Files)
             ▼
+--------------------------+
|      FastAPI Backend     | <---> [ Google Sheets API ]
|          (Brain)         |
+--------------------------+
             ▲
             │ (REST HTTP / JSON & Audio)
             │
+--------------------------+
|   Android Worker App     |
+--------------------------+
             │
             │ (Accessibility APIs / Intents)
             ▼
      [ WhatsApp App ]
```

### Component Responsibilities

1. **React Dashboard (Admin Portal)**:
   - Configures system parameters (Backend URL, Google Sheet URL, polling intervals).
   - Uploads Panchayat Secretary directory Excel spreadsheets and Library Cess Voice Broadcast audio files.
   - Monitors queue status, operational state, and tracks delivery logs.
2. **FastAPI Backend (Central Brain)**:
   - Manages state database (SQLite) containing settings, active file references, queues, execution history, and history logs.
   - Runs periodic background tasks to pull rows from Google Sheets, cross-reference Gram Panchayat names against the Secretary directory Excel spreadsheet, retrieve mobile numbers, and construct the dispatch queue.
   - Exposes clean REST API endpoints for Dashboard control operations and Android client sync calls.
   - Serves files (Excel, MP3) and records telemetry reported by the Android Worker.
3. **Android Worker (Execution Unit)**:
   - Polls the backend for batches of active tasks at regular intervals.
   - Downloads the active Library Cess Voice Broadcast audio file.
   - Utilizes Android Accessibility Services or Android Intents to automate opening WhatsApp, selecting the Panchayat Secretary's chat, attaching the audio file, and simulating the send trigger.
   - Processes the task batch sequentially and reports success/failure feedback back to the Backend API.

### Communication Flow
All node communication utilizes stateless, synchronous REST HTTP protocols. Data payloads are formatted as JSON, and binary payloads (Excel spreadsheets, MP3 files) are transferred as standard multi-part form data uploads or binary streams.

---

## 2. Folder Structure

The backend project structure prioritizes a maintainable, clean layout matching standard FastAPI guidelines:

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py                 # FastAPI application entrypoint and routing initialization
│   ├── config.py               # Settings definition (Pydantic settings, paths, defaults, columns)
│   ├── database.py             # SQLite engine setup, session creation helper, Base model class
│   ├── models/                 # SQLAlchemy database models
│   │   ├── __init__.py
│   │   ├── settings.py
│   │   ├── files.py
│   │   ├── queue.py
│   │   ├── logs.py
│   │   └── history.py          # QueueGenerationHistory ORM model
│   ├── schemas/                # Pydantic schemas for request validation & response modeling
│   │   ├── __init__.py
│   │   ├── settings.py
│   │   ├── queue.py
│   │   ├── logs.py
│   │   ├── history.py          # QueueGenerationHistory validation schemas
│   │   └── statistics.py
│   ├── routers/                # Endpoint router separations
│   │   ├── __init__.py
│   │   ├── admin.py            # Dashboard-specific endpoints
│   │   ├── worker.py           # Android-specific endpoints
│   │   └── health.py           # System diagnostics endpoints
│   ├── services/               # Modular business logic units
│   │   ├── __init__.py
│   │   ├── sheet_processor.py  # Google Sheet download and parser helper
│   │   ├── excel_processor.py  # Panchayat Secretary Excel directory parser and indexer
│   │   └── queue_generator.py  # Merges sheet, Excel, and settings to populate Queue
│   └── utils/                  # Shared utilities (file checkers, date parses, logger configs)
│       ├── __init__.py
│       └── file_utils.py
├── data/                       # Local persistent data directory (SQLite, audio, excel)
│   ├── database.db             # Development SQLite database file
│   ├── uploads/
│   │   ├── excel/              # Excel contact sheets archive
│   │   └── voice/              # Audio file versions
│   └── temp/                   # Transient runtime processing files
├── requirements.txt            # Package dependencies
└── README.md
```

### Folder Explanations
*   `app/main.py`: Bootstraps the application, configures CORS middleware, loads exceptions, and mounts routers.
*   `app/config.py`: Loads environment configurations (database paths, upload directories, column parameters) from local `.env` files.
*   `app/models/`: Direct ORM representation of database tables using SQLAlchemy.
*   `app/schemas/`: Validates inbound request JSON structure and formats output JSON structures (DTOs).
*   `app/routers/`: Separates admin dashboard API routes from worker execution routes for clean path mapping.
*   `app/services/`: Core logic files containing business operations (parsing Excel, fetching sheets) keeping controllers clean.
*   `data/`: Decoupled persistence root containing file directories and database files.

---

## 3. Database Design

A relational design implemented in **SQLite** for development and local deployment.

```
  +---------------------------+             +---------------------------+
  |    ExcelFiles             |             |    VoiceFiles             |
  +---------------------------+             +---------------------------+
  | PK  id: INTEGER           |             | PK  id: INTEGER           |
  |     filename: VARCHAR     |             |     filename: VARCHAR     |
  |     filepath: VARCHAR     |             |     filepath: VARCHAR     |
  |     filesize: VARCHAR     |             |     filesize: VARCHAR     |
  |     total_contacts: INT   |             |     duration: VARCHAR     |
  |     uploaded_at: DATETIME |             |     is_active: BOOLEAN    |
  |     is_active: BOOLEAN    |             |     uploaded_at: DATETIME |
  +---------------------------+             +---------------------------+
               ▲                                         ▲
               │ (optional metadata reference)           │ (active audio context)
               └───────────────────┐                     │
                                   │                     │
                             +-----+---------------------+-----+
                             |              Queue              |
                             +---------------------------------+
                             | PK  id: INTEGER                 |
                             |     name: VARCHAR               |
                             |     phone: VARCHAR              |
                             |     status: VARCHAR             |
                             |     source_row: VARCHAR         |
                             |     sheet_name: VARCHAR         |
                             | FK  voice_file_id: INTEGER      |
                             | FK  excel_file_id: INTEGER      |
                             |     created_at: DATETIME        |
                             |     updated_at: DATETIME        |
                             +---------------------------------+
                                               │
                                               │ (one-to-one or history link)
                                               ▼
                             +---------------------------------+
                             |              Logs               |
                             +---------------------------------+
                             | PK  id: INTEGER                 |
                             |     recipient_name: VARCHAR     |
                             |     phone_number: VARCHAR       |
                             |     status: VARCHAR             |
                             |     time_utc: DATETIME          |
                             |     event_type: VARCHAR         |
                             |     details: TEXT               |
                             | FK  queue_id: INTEGER (nullable)|
                             +---------------------------------+
```

### Table 1: Settings
Stores application-wide system configurations.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary Key.
*   `backend_url` [VARCHAR, NOT NULL]: Configured backend domain root.
*   `polling_interval` [INTEGER, NOT NULL]: Interval (seconds) for Android worker checks.
*   `app_version` [VARCHAR, NOT NULL]: Current backend system version string.
*   `queue_gen_interval` [INTEGER, NOT NULL, DEFAULT 6]: Scheduler run interval (hours) for automatic queue generation.

### Table 2: GoogleSheetConfiguration
Stores Google Sheet configurations.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary Key.
*   `spreadsheet_url` [VARCHAR, NOT NULL]: Complete URL to the Google Sheet.
*   `sheet_name` [VARCHAR, DEFAULT 'Sheet1']: Active sheet tab name.
*   `status` [VARCHAR, NOT NULL]: Mapped connection status (`connected` | `disconnected`).
*   `last_checked` [DATETIME]: Timestamp of last check.

### Table 3: ExcelFiles
Manages uploaded Panchayat Secretary directory spreadsheets.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary key.
*   `filename` [VARCHAR, NOT NULL]: Original name of the uploaded Excel file.
*   `filepath` [VARCHAR, NOT NULL]: Path to the file stored on disk.
*   `filesize` [VARCHAR, NOT NULL]: Readable size (e.g. "1.2 MB").
*   `total_contacts` [INTEGER, NOT NULL]: Count of contacts parsed from sheet.
*   `is_active` [BOOLEAN, DEFAULT TRUE]: True if this spreadsheet is currently used to cross-reference phone numbers.
*   `uploaded_at` [DATETIME, NOT NULL]: Upload timestamp.

### Table 4: VoiceFiles
Tracks audio reminders.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary Key.
*   `filename` [VARCHAR, NOT NULL]: Uploaded audio file name.
*   `filepath` [VARCHAR, NOT NULL]: Storage path on disk.
*   `filesize` [VARCHAR, NOT NULL]: Formatted size.
*   `duration` [VARCHAR, NOT NULL]: Audio play duration (e.g. "01:45").
*   `is_active` [BOOLEAN, DEFAULT TRUE]: Set to true for the voice message broadcasted.
*   `uploaded_at` [DATETIME, NOT NULL]: Upload timestamp.

### Table 5: Queue
Stores pending, in-progress, and completed Library Cess reminder tasks.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary Key.
*   `name` [VARCHAR, NOT NULL]: Gram Panchayat Name.
*   `phone` [VARCHAR, NOT NULL]: Panchayat Secretary Mobile Number (cross-referenced from Excel).
*   `status` [VARCHAR, DEFAULT 'pending']: Status lifecycle value:
    *   `pending`: Waiting to be processed by a worker.
    *   `processing`: Currently assigned to the Android Worker.
    *   `sent`: Successfully delivered.
    *   `failed`: Automation failed.
    *   `skipped`: Ignored because of invalid phone number, missing secretary contact, duplicate record, or administrator decision.
*   `source_row` [VARCHAR, NOT NULL]: Mapped row string (e.g. "Row 28").
*   `sheet_name` [VARCHAR, NOT NULL]: Mapped source sheet tab name (e.g. "Attendance").
*   `voice_file_id` [INTEGER, FK references VoiceFiles.id]: Audio track bound to this item.
*   `excel_file_id` [INTEGER, FK references ExcelFiles.id]: Origin Secretary directory.
*   `created_at` [DATETIME, DEFAULT CURRENT_TIMESTAMP]: Queue entry creation timestamp.
*   `updated_at` [DATETIME, DEFAULT CURRENT_TIMESTAMP]: Queue state modification timestamp.

### Table 6: Logs
Audit trails for all system executions, automated jobs, and errors.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary Key.
*   `recipient_name` [VARCHAR, NOT NULL]: Name of the Gram Panchayat, recipient, or "System Event".
*   `phone_number` [VARCHAR, NOT NULL]: Phone number or "Internal".
*   `status` [VARCHAR, NOT NULL]: State reported (`sent` | `failed` | `info`).
*   `time_utc` [DATETIME, DEFAULT CURRENT_TIMESTAMP]: Timestamp of occurrence.
*   `event_type` [VARCHAR, NOT NULL]: Classification (`Sheet Sync` | `Manual Queue` | `Cron Job`).
*   `details` [TEXT]: Mapped error messages or execution summaries (e.g. "ERR_DISCONNECTED").
*   `queue_id` [INTEGER, NULL, FK references Queue.id]: Links log to queue item if applicable.

### Table 7: QueueGenerationHistory
Audit trails for each run of the queue generation pipeline.
*   `id` [INTEGER, PK, AUTOINCREMENT]: Primary Key.
*   `started_at` [DATETIME, NOT NULL]: Job start timestamp.
*   `completed_at` [DATETIME, NOT NULL]: Job finish timestamp.
*   `generated_tasks` [INTEGER, NOT NULL]: Count of items added as `pending`.
*   `failed_tasks` [INTEGER, NOT NULL]: Count of items flagged as `skipped` or `failed` during parsing.
*   `trigger_type` [VARCHAR, NOT NULL]: Source trigger (`automatic` | `manual`).
*   `status` [VARCHAR, NOT NULL]: Output status (`success` | `failed`).

---

## 4. File Storage

Since this is a single-server application, file storage utilizes the local filesystem mounted directly onto the host environment inside the `data/` directory.

### Storage Scheme
1. **Panchayat Secretary Directory Sheets**:
   - Location: `data/uploads/excel/`
   - Naming Convention: `excel_{timestamp}_{original_name}` to prevent name clashes.
   - Mode: Read-only once parsed. The active file is marked `is_active = True` in the database, automatically deprecating old upload models.
2. **Library Cess Voice Broadcast Files**:
   - Location: `data/uploads/voice/`
   - Naming Convention: `voice_{timestamp}_{original_name}`
   - Mode: Read-only. The server serves the file over HTTP. Marking a new file active sets all previous records' `is_active` properties to `False`.
3. **Temporary Files**:
   - Location: `data/temp/`
   - Transient operations (e.g. downloading Google Sheets CSVs) occur here. Files are purged upon request completion or task termination.
4. **Logs (Optional File Fallbacks)**:
   - Location: `/app.log` file in root or configured database logger. Output is routed to the database logs table for dashboard integration, but system panics write directly to the local file logs.

---

## 5. Queue Generation Workflow

The workflow for generating queue entries follows a strict sequential pipeline, triggered either **manually** (via the Dashboard button) or **automatically** (scheduled to run dynamically at intervals read from settings, defaulting to every 6 hours):

```
       [ Run Trigger: Manual or Automatic ]
                        │
                        ▼
          [ Step 1: Read Configuration ]
  Load active GoogleSheetConfiguration and active ExcelFiles records.
                        │
                        ▼
          [ Step 2: Fetch Google Sheet ]
  Fetch sheet rows over HTTP and parse into CSV.
  *Log: "Google Sheet Downloaded"
                        │
                        ▼
       [ Step 3: Temporary Candidate List ]
  Create in-memory candidate list of rows. Identify Cess columns.
  *Log: "Google Sheet Parsed", "Detected Gram Panchayat column", "Detected Balance column"
  *This temporary list exists only in memory and is never written to DB.
                        │
                        ▼
               [ Step 4: Validation ]
  Check that Gram Panchayat Name, Balance, and Remarks columns are readable.
                        │
                        ▼
          [ Step 5: Duplicate Removal ]
  Deduplicate candidate entries based on Gram Panchayat Name.
                        │
                        ▼
          [ Step 6: Phone Cross-Reference ]
  Look up Panchayat Secretary Mobile Number from active Excel memory dictionary.
  *If Match: Log "Secretary Phone Matched"
  *If Missing: Log "Secretary Phone Missing"
                        │
                        ▼
           [ Step 7: Phone Validation ]
  Verify phone number matches E.164 compliance formats.
                        │
                        ▼
           [ Step 8: Queue Creation ]
  If Balance is blank OR Balance > 0:
      Insert successful matches into Queue table (status = 'pending').
      *Log: "Queue Item Created"
      If lookup failed, insert with status = 'skipped' and phone = 'UNKNOWN'.
  If Balance == 0:
      Skip row.
      *Log: "Skipped because Balance = 0"
                        │
                        ▼
     [ Step 9: Write QueueGenerationHistory ]
  Persist job metrics row to QueueGenerationHistory database table.
  *Log: "Queue Generation Completed"
```

Both manual and automatic execution routes invoke the exact same core pipeline service to ensure outcome parity and avoid duplicate implementations.

---

## 6. Google Sheet Processing

Google Sheet reading avoids heavy OAuth2 authentication complexity by utilizing public spreadsheet sharing rules.

### Configurable Columns
To support future layouts and departments without code rewrites, column names are centralized in `app/config.py`:
*   `GRAM_PANCHAYAT_NAME_COLUMN`: Column name representing the Gram Panchayat Name. Default: `"Name of the Gram Panchayat"`.
*   `BALANCE_AMOUNT_COLUMN`: Column name representing the Library Cess balance. Default: `"Balance amount to be remitted Rs."`.

### Processing Steps & Fuzzy Matching
1. **Authentication**:
   - Google Sheet must be configured with "Anyone with the link can view". This allows the backend to retrieve the sheet data directly as a CSV export over simple HTTP requests.
   - Request URL: `https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet={SHEET_NAME}`
2. **Reading & Parsing**:
   - The backend performs an HTTP GET request to the CSV export URL using `httpx`.
   - CSV content is parsed using Python's built-in `csv` module.
3. **Fuzzy Column Detection**:
   - Column matching does not require exact string matching. Column headers are normalized (converted to lowercase, whitespace collapsed, all punctuation and symbols stripped) before checking matches.
   - The system matches any column containing the normalized config terms:
     - Panchayat Name matching resolves `"Name of the Gram Panchayat"`, `"NAME OF THE GRAM PANCHAYAT"`, `"Name Of Gram Panchayat"`, `"name of gram panchayat"`.
     - Balance matching resolves `"Balance amount to be remitted Rs."`, `"Balance Amount"`, `"Balance Amount Rs."`, `"Balance Amount To Be Remitted"`.
4. **Error Handling**:
   - **Invalid URL format**: Checked with a regex match for Google Spreadsheet IDs. Returns HTTP `400 Bad Request`.
   - **Sheet Not Accessible (HTTP 404 / 403)**: Handled by returning `Disconnected` status and logging a "Sheet Access Denied" system event.
   - **Missing Columns**: Returns HTTP `422 Unprocessable Entity` stating the missing columns.

---

## 7. Excel Processing

Panchayat Secretary directories are processed locally using standard open-source libraries (`pandas` and `openpyxl`).

### Configurable Columns
*   `SECRETARY_NAME_COLUMN`: Column name in Excel for Gram Panchayat. Default: `"Name of the Gram Panchayat"`.
*   `SECRETARY_PHONE_COLUMN`: Column name in Excel for Secretary mobile. Default: `"Panchayat Secretary Mobile Number"`.

### Normalization & Lookup
1. **Single-Load Parsing**:
   - During queue generation, the active Excel file is loaded from disk **only once**.
2. **In-Memory Dictionary Indexing**:
   - The backend parses the active directory sheet and constructs an in-memory lookup index:
     `Normalized Gram Panchayat Name -> Panchayat Secretary Mobile Number`
3. **Normalization Rules**:
   - Normalization must trim spaces, convert to lowercase, collapse repeated spaces, and ignore punctuation, commas, and periods.
   - Examples: `"Komali"`, `" KOMALI"`, `"komali"`, and `"Komali."` all resolve to `"komali"`.
4. **Duplicate Handling**:
   - If duplicates are detected in the name column, the first instance is kept, and subsequent duplicates are discarded.
5. **Phone Number Validation**:
   - Phone numbers are validated against E.164 compliance formats (e.g. `^\+?[1-9]\d{6,14}$`). Invalid formats mark the candidate as `skipped` in the Queue table.

---

## 8. Voice File Processing

Broadcast voice messages are served directly by the backend to simplify deployment.

### File Workflow
1. **Upload**:
   - Dashboard uploads files via `POST /api/admin/voice/upload` as multi-part form data.
   - Form parameters validate file types (`audio/mpeg`, `audio/wav`).
2. **Replacement & Versioning**:
   - Incoming files are saved to `data/uploads/voice/`.
   - The system sets all previous `is_active` properties in the `VoiceFiles` database table to `False`, and sets the new record to `True`.
3. **Serving Android**:
   - The active audio file is served static-file style from the backend:
     `GET /api/worker/voice/active`
   - Custom headers are returned (e.g. `Content-Type: audio/mpeg`, `Content-Length`). The file is streamed to the Android client.

---

## 9. REST API Design

The following list defines the REST API surface:

### 1. GET `/api/health`
*   **Purpose**: Checks backend system and connected worker device health.
*   **Response (200 OK)**:
    ```json
    {
      "backendStatus": "online",
      "workerStatus": "connected",
      "currentTime": "10:45:12 AM",
      "connectedDeviceName": "Pixel 7 Pro"
    }
    ```

### 2. GET `/api/admin/dashboard`
*   **Purpose**: Returns all dashboard overview metrics and configurations in a single request.
*   **Response (200 OK)**:
    ```json
    {
      "backendStatus": "online",
      "workerStatus": "connected",
      "queueCount": 42,
      "messagesSentToday": 128,
      "failedMessages": 3,
      "currentVoice": "Reminder.mp3",
      "currentGoogleSheet": "Attendance Sheet",
      "lastQueueGeneration": "2026-07-03T10:30:00Z"
    }
    ```

### 3. POST `/api/admin/excel/upload`
*   **Purpose**: Upload Panchayat Secretary Excel spreadsheet directory.
*   **Request**: Multi-part form-data: `file` (binary)
*   **Response (201 Created)**:
    ```json
    {
      "filename": "secretary_directory.xlsx",
      "totalContacts": 1248,
      "uploadedAt": "2026-07-03T15:40:00Z"
    }
    ```

### 4. POST `/api/admin/voice/upload`
*   **Purpose**: Upload and activate voice broadcast audio.
*   **Request**: Multi-part form-data: `file` (binary)
*   **Response (201 Created)**:
    ```json
    {
      "filename": "reminder_speech.mp3",
      "duration": "01:45",
      "fileSize": "2.4 MB",
      "status": "live"
    }
    ```

### 5. POST `/api/admin/sheet/configure`
*   **Purpose**: Update active Google Sheet URL.
*   **Request (JSON)**:
    ```json
    {
      "url": "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5/edit"
    }
    ```
*   **Response (200 OK)**:
    ```json
    {
      "status": "connected",
      "sheetName": "Sheet1",
      "totalRows": 1245,
      "lastChecked": "2026-07-03T21:30:00Z"
    }
    ```

### 6. POST `/api/admin/queue/generate`
*   **Purpose**: Trigger background task to parse sheet, cross-reference Excel index, and generate message queue items.
*   **Response (200 OK)**:
    ```json
    {
      "status": "success",
      "addedToQueue": 42,
      "skippedRows": 2
    }
    ```

### 7. GET `/api/admin/queue`
*   **Purpose**: Retrieve queue items including their status and source details.
*   **Response (200 OK)**:
    ```json
    [
      {
        "id": 1,
        "name": "Komali GP",
        "phone": "+919848012345",
        "status": "pending",
        "voiceFile": "reminder_speech.mp3",
        "sourceRow": "Row 28",
        "sheetName": "Attendance",
        "createdAt": "2026-07-03T10:42:00Z",
        "updatedAt": "2026-07-03T10:42:00Z"
      }
    ]
    ```

### 8. DELETE `/api/admin/queue`
*   **Purpose**: Reset/clear the message queue.
*   **Response (200 OK)**:
    ```json
    {
      "status": "cleared"
    }
    ```

### 9. GET `/api/worker/tasks`
*   **Purpose**: Android worker requests a batch of pending queue items.
*   **Response (200 OK)**:
    ```json
    {
      "tasks": [
        {
          "id": 1,
          "name": "Rahul",
          "phone": "+919876543210",
          "voiceFileDownloadUrl": "/api/worker/voice/active",
          "sourceRow": "Row 24"
        },
        {
          "id": 2,
          "name": "Ananya",
          "phone": "+919812345678",
          "voiceFileDownloadUrl": "/api/worker/voice/active",
          "sourceRow": "Row 25"
        }
      ]
    }
    ```
    *Note: Returned items are automatically updated from `pending` to `processing` status in the DB.*

### 10. GET `/api/worker/voice/active`
*   **Purpose**: Serves active MP3 file stream to Android worker.
*   **Response (200 OK)**: Binary stream (`audio/mpeg`).

### 11. POST `/api/worker/logs/report`
*   **Purpose**: Android worker reports delivery result for an individual completed task.
*   **Request (JSON)**:
    ```json
    {
      "queueId": 1,
      "status": "sent",
      "details": "Message delivered successfully"
    }
    ```
    *Note: Backend updates status of the Queue item (from `processing` to `sent` or `failed`) and appends a row to Logs.*

### 12. GET `/api/admin/logs`
*   **Purpose**: Fetch all system events and delivery logs.
*   **Response (200 OK)**:
    ```json
    {
      "data": [
        {
          "id": "l1",
          "name": "Komali GP",
          "phone": "+919848012345",
          "status": "sent",
          "createdAt": "10:42:05 AM",
          "type": "Sheet Sync",
          "reason": "-"
        }
      ],
      "totalEntries": 2463
    }
    ```

### 13. POST `/api/admin/settings`
*   **Purpose**: Save configuration settings.
*   **Request (JSON)**:
    ```json
    {
      "backendUrl": "https://api.whatsapp-reminder.internal/v2",
      "pollingInterval": 15
    }
    ```
*   **Response (200 OK)**:
    ```json
    {
      "status": "saved"
    }
    ```

---

## 10. Android Communication

The Android Worker App retrieves tasks in batches to reduce API calls and improve performance.

```
       [ Android Worker App ]                       [ FastAPI Backend ]
                 │                                           │
                 │ (1) Polling request: GET /tasks           │
                 ├──────────────────────────────────────────>│
                 │                                           │
                 │ (2) Returns list of tasks                 │
                 │     (Status transitions to 'processing')  │
                 │<──────────────────────────────────────────┤
                 │                                           │
                 │ (3) Audio download: GET /voice/active     │
                 ├──────────────────────────────────────────>│
                 │                                           │
                 │ (4) Returns MP3 Audio stream              │
                 │<──────────────────────────────────────────┤
                 │                                           │
                 │ [ Loops through tasks list sequentially ] │
                 │ [ Executes Intent Trigger automation ]    │
                 │                                           │
                 │ (5) Report result: POST /logs/report      │
                 │     (Report individual task completion)   │
                 ├──────────────────────────────────────────>│
                 │                                           │
                 │ (6) Acknowledged & status updated         │
                 │     (Status transitions to 'sent'/'failed')│
                 │<──────────────────────────────────────────┤
                 ▼                                           ▼
```

### Steps & Handling
1. **Pulling Batch Work**:
   - The Android client polls the backend by sending a GET request to `/api/worker/tasks` every `polling_interval` seconds.
   - The backend returns a batch of pending tasks. The backend transitions the status of these items from `pending` to `processing` to prevent concurrent assignments.
2. **Audio File Retrieval**:
   - Before executing dispatches, the Android app downloads the broadcast file from `/api/worker/voice/active`.
   - The file is cached locally on the device directory to avoid redundant downloads.
3. **Execution Reporting**:
   - The Android app loops through the batch and executes each task sequentially.
   - As each task completes, the app reports the result by calling `POST /api/worker/logs/report`.
   - The backend updates the item's status in the database to `sent` or `failed` (or `success` / `failed`) and inserts a log row.
4. **Failure Recovery**:
   - If the Android device crashes or loses connection during execution, items may remain stuck in `processing`.
   - A server background job periodically checks for items stuck in `processing` for more than 15 minutes, resetting their status back to `pending`.

---

## 11. Dashboard Communication

The Dashboard is designed to be highly responsive by calling a unified dashboard status API.

### Operations
*   **Unified Dashboard Loading**: The Dashboard Overview page loads all summary details, operational states, active voice name, sheet name, and stats via a single call to `GET /api/admin/dashboard`, eliminating multiple redundant API requests.
*   **File Uploads (Excel, MP3)**: Utilizes browser-supported `FormData` objects with progress tracking.
*   **Settings Updates**: Settings saved on the Settings page are posted to the backend and stored in SQLite. The dashboard also caches these configurations in local storage (`localStorage`) to guarantee quick UI rendering on page load.

---

## 12. Error Handling & Cess Balance parsing

*   **Cess Balance Parsing Rules**:
    - Balance values may appear as floats (`381.52`), integers with commas (`1,250`), zeroes (`0`, `0.00`), dashes (`-`), blanks, `NULL`, or spaces.
    - Standard cleaning strips commas and whitespace.
    - If parsing results in a positive float (Balance > 0) or is completely blank/`-`/`NULL`, it is considered a **valid reminder candidate**.
    - If parsing results in zero (Balance == 0), the row is **skipped**.
    - Parsing errors on single rows are logged as warnings and skipped, continuing processing for remaining rows.
*   **Excel Lookup Failure**:
    - If a Gram Panchayat name from the Google Sheet cannot be found in the Secretary Excel directory, a warning log is recorded: `Secretary phone not found for Gram Panchayat: XXXXX`.
    - Processing continues. A Queue record is created with status `skipped` and phone `UNKNOWN`.
*   **Single-Row Fault Tolerance**:
    - Under no circumstances will a missing phone number, malformed row, missing remarks, or invalid balance value abort the queue generation task. The pipeline logs the row failure and continues processing the rest of the sheet.

---

## 13. Security

Since this is designed for a local deployment (suitable for a college project), the security architecture prioritizes simplicity:

1. **API Key Authentication**:
   - Access is restricted using FastAPI's standard `APIKeyHeader` security dependency looking up header:
     `X-API-KEY: {SECRET_TOKEN}`
   - Registers the security scheme in OpenAPI, adding the "Authorize" button to Swagger UI.
2. **CORS Configuration**:
   - CORS is configured to only allow requests originating from the Dashboard's local domain (e.g. `http://localhost:5173`).
3. **Database Security**:
   - The SQLite database file (`database.db`) is stored inside the `data/` directory, which is protected from direct web access.

---

## 14. Future Scalability

While the current version only supports a single Android worker, single Google Sheet, and single audio reminder campaign, the database design can be easily extended to support multi-campaign features:

1. **Multiple Android Devices**:
   - The `Queue` table can be updated to include an `android_device_id` column.
   - Android devices can register themselves with unique IDs, and request only queue items assigned to their device ID.
2. **Multiple Sheets / Campaigns**:
   - We can allow multiple entries in the `GoogleSheetConfiguration` table.
   - The `Queue` table would map to specific Google Sheet configurations via a foreign key `sheet_config_id`.
3. **Task Scheduling**:
   - The automatic generation mode can be configured to target multiple intervals and trigger distinct generation runs dynamically.

---

## 15. Final Workflow Diagram

This text-based flowchart shows the end-to-end data lifecycle:

```
[ Admin User ]
   │
   ├─► (Uploads Secretary Excel Directory) ─► [ 1. Store in uploads/excel/ ]
   │                                          [ 2. Load active Excel list once ]
   │                                          [ 3. Build normalized Name -> Mobile index ]
   │
   ├─► (Uploads Cess Voice MP3) ────────────► [ 1. Store in uploads/voice/ ]
   │                                          [ 2. Set as active Cess audio ]
   │
   └─► (Enters Google Sheet URL) ──────────► [ 1. Validate Sheet URL accessibility ]
                                              [ 2. Periodically read sheet rows ]
                                                     │
                                                     ▼
                                      [ 3. Build Candidate List ]
                                      Generate temporary in-memory list of GP rows 
                                      where cess remittance status is empty.
                                                     │
                                                     ▼
                                      [ 4. Parse Cess Balances ]
                                      Evaluate balances: > 0 or blank -> Queue candidate.
                                      balance == 0 -> Skip row.
                                                     │
                                                     ▼
                                      [ 5. Match Secretary Mobile ]
                                      Lookup Gram Panchayat name in Secretary index
                                      using normalized name mapping.
                                                     │
                                                     ▼
                                      [ 6. Queue & History Creation ]
                                      Insert items to Queue; record generation history.
                                                     │
                                                     ▼
                                      [ 7. Android Worker Polls ]
                                      Worker requests GP tasks in batch.
                                      Worker downloads active Cess audio.
                                      State transitions to 'processing'.
                                                     │
                                                     ▼
                                      [ 8. Sequential Dispatch ]
                                      Worker loops through tasks, automates WhatsApp
                                      send to Secretary, and reports results.
                                                     │
                                                     ▼
                                      [ 9. Dashboard Monitoring ]
                                      Dashboard calls unified dashboard endpoint
                                      for real-time tracking stats and logs.
```

---

## 16. Verification Plan

This plan validates that the backend implements the Government Gram Panchayat Library Cess Reminder workflows correctly.

### 1. Endpoint Integrations Verification
The test client verifies the following sequence:
- **Panchayat Secretary Directory Upload**: Uploads `secretary.xlsx` containing secretary name and mobile number columns, verifying successful row indexing.
- **Cess Voice Broadcast Upload**: Uploads the active MP3 audio reminder, verifying server storage and active reference flag updating.
- **Government Google Sheet Synchronization**: Configures the spreadsheet URL and tab name, requesting connection validation and downloading the public CSV format.
- **Library Cess Queue Generation**: Runs the queue generator pipeline, populating the `Queue` table and logging performance details.
- **Worker Retrieval**: Performs a `GET /api/worker/tasks` request to verify the worker successfully retrieves the generated tasks.

### 2. Business Rules & Parser Validations
The generation run must satisfy these specific cases:
- **Balance > 0 (e.g. `381.52`, `1,250`)**: Evaluated as a positive balance and inserted into the `Queue` table as `pending`.
- **Balance Blank, `-`, or `NULL`**: Evaluated as a blank balance and inserted into the `Queue` table as `pending` to ensure reminders are dispatched.
- **Balance = 0 or `0.00`**: Row is skipped. Log event records `Skipped because Balance = 0`.
- **Panchayat Secretary Phone Found**: Queue record created with the mobile number fetched from the indexed lookup. Log event records `Secretary Phone Matched`.
- **Panchayat Secretary Phone Missing**: A warning is logged (`Secretary Phone Missing`), queue generation continues, and a Queue record is inserted with status `skipped` and phone `UNKNOWN`.
