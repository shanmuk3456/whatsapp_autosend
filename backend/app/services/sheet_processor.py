import re
import csv
import httpx
from typing import List, Dict, Any
from app.config import settings

class SheetProcessor:
    @staticmethod
    def get_csv_url(url: str, sheet_name: str = "Sheet1") -> str:
        match = re.search(r"/d/([a-zA-Z0-9-_]+)", url)
        if not match:
            raise ValueError("Invalid Google Spreadsheet URL format. Could not extract spreadsheet ID.")
        spreadsheet_id = match.group(1)
        return f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}/gviz/tq?tqx=out:csv&sheet={sheet_name}"

    @staticmethod
    def normalize_header(h: str) -> str:
        # lowercase, remove non-alphanumeric characters and spaces
        h = h.lower()
        h = re.sub(r'[^a-z0-9]', '', h)
        return h

    @classmethod
    async def fetch_and_parse(cls, url: str, sheet_name: str = "Sheet1") -> List[Dict[str, Any]]:
        csv_url = cls.get_csv_url(url, sheet_name)
        
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(csv_url)
            if response.status_code != 200:
                raise ValueError(f"Failed to fetch Google Sheet. HTTP Status: {response.status_code}")
        
        csv_text = response.text
        lines = csv_text.splitlines()
        if not lines:
            raise ValueError("The downloaded Google Sheet is empty.")
            
        reader = csv.reader(lines)
        raw_headers = next(reader)
        headers = [h.strip() for h in raw_headers]
        normalized_headers = [cls.normalize_header(h) for h in headers]
        
        # Configuration target headers
        target_gp_norm = cls.normalize_header(settings.GRAM_PANCHAYAT_NAME_COLUMN)
        target_bal_norm = cls.normalize_header(settings.BALANCE_AMOUNT_COLUMN)
        
        gp_idx = -1
        bal_idx = -1
        rem_idx = -1
        
        # 1. Look for Panchayat Name Column
        for idx, h_norm in enumerate(normalized_headers):
            if h_norm == target_gp_norm:
                gp_idx = idx
                break
        if gp_idx == -1:
            for idx, h_norm in enumerate(normalized_headers):
                if "grampanchayat" in h_norm or ("panchayat" in h_norm and "name" in h_norm) or "gpname" in h_norm:
                    gp_idx = idx
                    break
        if gp_idx == -1:
            for idx, h in enumerate(headers):
                if "panchayat" in h.lower():
                    gp_idx = idx
                    break

        # 2. Look for Balance Column
        for idx, h_norm in enumerate(normalized_headers):
            if h_norm == target_bal_norm:
                bal_idx = idx
                break
        if bal_idx == -1:
            for idx, h_norm in enumerate(normalized_headers):
                if "balanceamount" in h_norm or "balance" in h_norm or "balancetoberemitted" in h_norm:
                    bal_idx = idx
                    break
        if bal_idx == -1:
            for idx, h in enumerate(headers):
                if "balance" in h.lower() or "remitted" in h.lower():
                    bal_idx = idx
                    break

        # 3. Look for Remarks/Reason Column
        for idx, h_norm in enumerate(normalized_headers):
            if "remark" in h_norm or "reason" in h_norm:
                rem_idx = idx
                break
        if rem_idx == -1:
            for idx, h in enumerate(headers):
                if "reason" in h.lower() or "remark" in h.lower() or "not remitted" in h.lower():
                    rem_idx = idx
                    break
                    
        # Check required columns
        if gp_idx == -1:
            raise ValueError(f"Could not detect Panchayat Name column (target: '{settings.GRAM_PANCHAYAT_NAME_COLUMN}'). Found headers: {headers}")
        if bal_idx == -1:
            raise ValueError(f"Could not detect Balance column (target: '{settings.BALANCE_AMOUNT_COLUMN}'). Found headers: {headers}")
            
        candidates = []
        # Row numbering starts at 2 (since row 1 is headers)
        for i, row in enumerate(reader, start=2):
            if not row or len(row) <= max(gp_idx, bal_idx):
                continue
                
            gp_val = row[gp_idx].strip()
            bal_val = row[bal_idx].strip()
            
            # Remarks/reason is optional
            rem_val = ""
            if rem_idx != -1 and len(row) > rem_idx:
                rem_val = row[rem_idx].strip()
                
            if not gp_val:
                continue
                
            candidates.append({
                "panchayat_name": gp_val,
                "balance_amount": bal_val,
                "remarks": rem_val,
                "source_row": f"Row {i}",
                "gp_col_name": headers[gp_idx],
                "bal_col_name": headers[bal_idx]
            })
            
        return candidates
