import re
import csv
import httpx
import pandas as pd
from collections import Counter
from typing import List, Dict, Any, Optional, Tuple
from app.config import settings
from app.services.excel_processor import ExcelProcessor

SERIAL_HEADERS = {"s no", "sl no", "sr no", "serial no", "serial number", "sno", "slno"}
OPTIONAL_NOTE_KEYWORDS = ("remark", "reason", "comment", "note", "not remitted")
EMPTY_CELL_VALUES = {"", "-", "--", "na", "n/a", "nil", "null", "none", "nan"}
INCOMPLETE_STATUS_VALUES = {
    "pending",
    "incomplete",
    "not completed",
    "not submitted",
    "not started",
    "not done",
    "no",
    "false",
    "unpaid",
    "overdue",
    "fail",
    "failed",
    "in progress",
    "wip",
}


def parse_balance(val: str) -> Optional[float]:
    if not val:
        return None
    val_clean = val.strip().replace(",", "")
    if val_clean.lower() in ["-", "", "null", "none", "nan"]:
        return None
    try:
        return float(val_clean)
    except ValueError:
        return None


def _is_balance_header(header_norm: str) -> bool:
    bal_cfg = ExcelProcessor.normalize_header_words(settings.BALANCE_AMOUNT_COLUMN)
    return (
        header_norm == bal_cfg
        or "balance" in header_norm
        or "remitted" in header_norm
    )


def _is_cell_incomplete(val: str, is_balance_col: bool) -> bool:
    cleaned = val.strip()
    if is_balance_col:
        bal = parse_balance(cleaned)
        return bal is None or bal > 0.0

    lowered = cleaned.lower()
    return lowered in (EMPTY_CELL_VALUES | INCOMPLETE_STATUS_VALUES)


def parse_progress_table(raw_headers: List[str], rows: List[List[Any]]) -> List[Dict[str, Any]]:
    """
    Format-independent progress table parser.
    Detects the Panchayat identifier column dynamically and inspects all
    relevant completion/status columns by column position (safe for duplicate headers).
    """
    headers = [str(h).strip() if h is not None else "" for h in raw_headers]
    if not headers or all(h == "" for h in headers):
        raise ValueError("The uploaded spreadsheet has no header row.")

    gp_idx = ExcelProcessor.detect_panchayat_column(headers)
    norm_headers = [ExcelProcessor.normalize_header_words(h) for h in headers]

    bal_idx = -1
    rem_idx = -1
    candidate_cols: List[Tuple[int, str, bool]] = []
    optional_cols: List[Tuple[int, str, bool]] = []

    for idx, h in enumerate(headers):
        if idx == gp_idx or not h:
            continue
        h_norm = norm_headers[idx]
        if h_norm in SERIAL_HEADERS:
            continue

        is_bal = _is_balance_header(h_norm)
        if is_bal and bal_idx == -1:
            bal_idx = idx

        is_optional_note = any(k in h_norm for k in OPTIONAL_NOTE_KEYWORDS)
        if is_optional_note:
            if rem_idx == -1:
                rem_idx = idx
            optional_cols.append((idx, h, is_bal))
        else:
            candidate_cols.append((idx, h, is_bal))

    # If the sheet only had optional note columns besides GP name, inspect them too
    required_cols = candidate_cols if candidate_cols else optional_cols

    # Disambiguate duplicate column headers by position when reporting missing fields
    header_counts = Counter(h for _, h, _ in required_cols)
    labeled_cols = [
        (idx, f"{h} (col {idx + 1})" if header_counts[h] > 1 else h, is_bal)
        for idx, h, is_bal in required_cols
    ]

    results: List[Dict[str, Any]] = []
    for row_num, row in enumerate(rows, start=2):
        if not row or len(row) <= gp_idx:
            continue

        gp_raw = row[gp_idx]
        gp_val = "" if gp_raw is None else str(gp_raw).strip()
        if not gp_val or gp_val.lower() == "nan":
            continue

        missing_fields: List[str] = []
        for idx, label, is_bal in labeled_cols:
            cell_raw = row[idx] if idx < len(row) else ""
            cell_val = "" if cell_raw is None else str(cell_raw).strip()
            if cell_val.lower() == "nan":
                cell_val = ""
            if _is_cell_incomplete(cell_val, is_bal):
                missing_fields.append(label)

        bal_val = ""
        if bal_idx != -1 and bal_idx < len(row) and row[bal_idx] is not None:
            bal_val = str(row[bal_idx]).strip()

        rem_val = ""
        if rem_idx != -1 and rem_idx < len(row) and row[rem_idx] is not None:
            rem_val = str(row[rem_idx]).strip()

        results.append({
            "panchayat_name": gp_val,
            "normalized_name": ExcelProcessor.normalize_panchayat_name(gp_val),
            "is_complete": len(missing_fields) == 0,
            "missing_fields": missing_fields,
            "balance_amount": bal_val,
            "remarks": rem_val,
            "source_row": f"Row {row_num}",
            "gp_col_name": headers[gp_idx],
            "bal_col_name": headers[bal_idx] if bal_idx != -1 else "",
        })

    return results


def match_directory_with_progress(
    directory: Dict[str, Dict[str, str]],
    progress_rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Matches master Secretary Directory against parsed progress spreadsheet rows.
    Identifies both missing Panchayats and incomplete Panchayats.
    """
    progress_by_name: Dict[str, List[Dict[str, Any]]] = {}
    for row in progress_rows:
        norm = row.get("normalized_name") or ExcelProcessor.normalize_panchayat_name(row.get("panchayat_name", ""))
        if not norm:
            continue
        progress_by_name.setdefault(norm, []).append(row)

    attention_required: List[Dict[str, Any]] = []
    completed: List[Dict[str, Any]] = []
    missing_count = 0
    incomplete_count = 0

    for norm_name, entry in directory.items():
        matched_rows = progress_by_name.get(norm_name)
        record = {
            "panchayat_secretary_name": entry["secretary_name"],
            "panchayat_name": entry["panchayat_name"],
            "mobile_number": entry["mobile_number"],
        }
        if not matched_rows:
            missing_count += 1
            record.update(
                completion_status="missing",
                missing_fields=["Missing from progress spreadsheet"],
                source_row="Missing",
            )
            attention_required.append(record)
            continue

        all_missing_fields = list(
            dict.fromkeys(f for r in matched_rows for f in r.get("missing_fields", []))
        )
        is_complete = all(r.get("is_complete", False) for r in matched_rows)
        source_row = matched_rows[0].get("source_row", "Row 2")

        if not is_complete:
            incomplete_count += 1
            record.update(
                completion_status="incomplete",
                missing_fields=all_missing_fields,
                source_row=source_row,
            )
            attention_required.append(record)
        else:
            record.update(
                completion_status="completed",
                missing_fields=[],
                source_row=source_row,
            )
            completed.append(record)

    return {
        "attention_required": attention_required,
        "completed": completed,
        "counts": {
            "total_directory": len(directory),
            "missing": missing_count,
            "incomplete": incomplete_count,
            "completed": len(completed),
            "attention_required": len(attention_required),
        },
    }


class SheetProcessor:
    @staticmethod
    def get_csv_url(url: str, sheet_name: str = "Sheet1") -> str:
        match = re.search(r"/d/([a-zA-Z0-9-_]+)", url)
        if not match:
            raise ValueError("Invalid Google Spreadsheet URL format. Could not extract spreadsheet ID.")
        spreadsheet_id = match.group(1)
        return f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}/gviz/tq?tqx=out:csv&sheet={sheet_name}"

    @classmethod
    async def fetch_and_parse(cls, url: str, sheet_name: str = "Sheet1") -> List[Dict[str, Any]]:
        csv_url = cls.get_csv_url(url, sheet_name)

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(csv_url)
            if response.status_code != 200:
                raise ValueError(f"Failed to fetch Google Sheet. HTTP Status: {response.status_code}")

        lines = response.text.splitlines()
        if not lines:
            raise ValueError("The downloaded Google Sheet is empty.")

        reader = csv.reader(lines)
        raw_headers = next(reader, None)
        if not raw_headers:
            raise ValueError("The downloaded Google Sheet has no header row.")

        rows = list(reader)
        return parse_progress_table(raw_headers, rows)

    @classmethod
    def parse_excel(cls, filepath: str) -> List[Dict[str, Any]]:
        """
        Parses an uploaded Excel progress spreadsheet without renaming duplicate headers.
        """
        df = pd.read_excel(filepath, header=None, dtype=str, engine="calamine").fillna("")
        if df.empty:
            raise ValueError("The uploaded Excel progress spreadsheet is empty.")
        raw_headers = df.iloc[0].tolist()
        rows = df.iloc[1:].values.tolist()
        return parse_progress_table(raw_headers, rows)
