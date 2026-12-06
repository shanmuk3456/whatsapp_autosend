import pandas as pd
import re
from typing import Dict, List, Tuple
from app.config import settings

PANCHAYAT_HEADER_ALIASES = [
    "gp name",
    "gram panchayat name",
    "village name",
    "mandal name",
    "panchayat name",
]

SECRETARY_HEADER_ALIASES = [
    "panchayat secretary name",
    "name of panchayat secretary",
    "name of the panchayat secretary",
    "secretary name",
    "name of the secretary",
    "name of secretary",
    "panchayat sec name",
    "sec name",
    "secretary",
    "ps name",
]

PHONE_HEADER_ALIASES = [
    "mobile number",
    "panchayat secretary mobile number",
    "secretary mobile number",
    "mobile no",
    "phone number",
    "phone no",
    "contact number",
    "mobile",
    "phone",
    "contact",
]

NON_LOCATION_KEYWORDS = ("secretary", "mobile", "phone", "contact", "number")


class ExcelProcessor:
    @staticmethod
    def normalize_header_words(header: str) -> str:
        if header is None:
            return ""
        h = str(header).lower()
        h = re.sub(r"[^a-z0-9]+", " ", h)
        return re.sub(r"\s+", " ", h).strip()

    @classmethod
    def normalize_panchayat_name(cls, name: str) -> str:
        return cls.normalize_header_words(name)

    @classmethod
    def detect_panchayat_column(cls, headers: List[str]) -> int:
        """
        Detects the Panchayat/location identifier column index from a list of headers.
        Never assumes fixed column position or requires all aliases.
        Raises ValueError if no recognizable Panchayat identifier exists.
        """
        legacy_norm = cls.normalize_header_words(settings.GRAM_PANCHAYAT_NAME_COLUMN)
        targets = PANCHAYAT_HEADER_ALIASES + ([legacy_norm] if legacy_norm not in PANCHAYAT_HEADER_ALIASES else [])

        idx = cls._detect_column_by_aliases(headers, targets)
        if idx != -1:
            return idx

        # Pass 2: safe alias substring match (excluding secretary/phone columns)
        safe_headers = [
            "" if any(k in cls.normalize_header_words(h) for k in NON_LOCATION_KEYWORDS) else h
            for h in headers
        ]
        idx = cls._detect_column_by_aliases(
            safe_headers, [], ("gram panchayat", "gp name", "panchayat", "village name", "mandal name")
        )
        if idx != -1:
            return idx

        raise ValueError(
            "Could not detect a Panchayat identifier column. "
            "Expected one of: GP Name, Gram Panchayat Name, Village Name, Mandal Name, Panchayat Name. "
            f"Found headers: {headers}"
        )

    @classmethod
    def _detect_column_by_aliases(cls, headers: List[str], aliases: List[str], fallback_keywords: Tuple[str, ...] = ()) -> int:
        normalized = [cls.normalize_header_words(h) for h in headers]
        for alias in aliases:
            for idx, col_norm in enumerate(normalized):
                if col_norm == alias:
                    return idx
        if fallback_keywords:
            for idx, col_norm in enumerate(normalized):
                if any(k in col_norm for k in fallback_keywords):
                    return idx
        return -1

    @classmethod
    def load_secretary_directory(cls, filepath: str) -> Tuple[Dict[str, Dict[str, str]], int, int]:
        """
        Loads the master Panchayat Secretary Excel directory.
        Returns:
        - directory: Dict[normalized_panchayat_name, {"panchayat_name", "secretary_name", "mobile_number"}]
        - total_contacts: Total valid parsed rows
        - duplicate_count: Count of duplicate Panchayat names encountered and skipped
        """
        df = pd.read_excel(filepath, dtype=str, engine="calamine").fillna("")
        raw_columns = [str(col).strip() for col in df.columns]

        try:
            name_col_idx = cls.detect_panchayat_column(raw_columns)
        except ValueError:
            # Fallback to configured secretary name column if different
            cfg_norm = cls.normalize_header_words(settings.SECRETARY_NAME_COLUMN)
            name_col_idx = cls._detect_column_by_aliases(raw_columns, [cfg_norm], ("panchayat", "village", "mandal"))
            if name_col_idx == -1:
                raise ValueError(
                    "Excel directory is missing required Panchayat Name column. "
                    f"Found columns: {raw_columns}"
                )

        phone_aliases = [cls.normalize_header_words(settings.SECRETARY_PHONE_COLUMN)] + PHONE_HEADER_ALIASES
        phone_col_idx = cls._detect_column_by_aliases(
            raw_columns, phone_aliases, ("phone", "mobile", "contact", "number")
        )
        if phone_col_idx == -1:
            raise ValueError(
                "Excel directory is missing required Mobile Number column. "
                f"Found columns: {raw_columns}"
            )

        secretary_col_idx = cls._detect_column_by_aliases(
            raw_columns, SECRETARY_HEADER_ALIASES, ("secretary",)
        )
        # Avoid mistaking the phone column for secretary name if phone header says "Panchayat Secretary Mobile Number"
        if secretary_col_idx == phone_col_idx or (
            secretary_col_idx != -1
            and any(k in cls.normalize_header_words(raw_columns[secretary_col_idx]) for k in ("mobile", "phone", "number", "contact"))
        ):
            secretary_col_idx = -1

        directory: Dict[str, Dict[str, str]] = {}
        duplicate_count = 0
        total_contacts = 0

        for _, row in df.iterrows():
            name_val = str(row.iloc[name_col_idx]).strip()
            phone_val = str(row.iloc[phone_col_idx]).strip()
            secretary_val = str(row.iloc[secretary_col_idx]).strip() if secretary_col_idx != -1 else ""

            if not name_val or name_val.lower() == "nan" or not phone_val or phone_val.lower() == "nan":
                continue

            normalized_name = cls.normalize_panchayat_name(name_val)
            if not normalized_name:
                continue

            if phone_val.endswith(".0"):
                phone_val = phone_val[:-2]
            phone_val = re.sub(r"[\s\-\(\)]", "", phone_val)

            if secretary_val.lower() == "nan":
                secretary_val = ""

            if normalized_name in directory:
                duplicate_count += 1
                continue

            directory[normalized_name] = {
                "panchayat_name": name_val,
                "secretary_name": secretary_val,
                "mobile_number": phone_val,
            }
            total_contacts += 1

        return directory, total_contacts, duplicate_count

    @classmethod
    def load_contacts_index(cls, filepath: str) -> Tuple[Dict[str, str], int, int]:
        """
        Backwards-compatible wrapper returning Normalized Panchayat Name -> Mobile Number.
        """
        directory, total_contacts, duplicate_count = cls.load_secretary_directory(filepath)
        index = {k: v["mobile_number"] for k, v in directory.items()}
        return index, total_contacts, duplicate_count

    @staticmethod
    def validate_phone(phone: str) -> bool:
        """
        Validates E.164 compliance standard format:
        e.g. +919876543210, +15550192834, or standard 10+ digits numerical
        """
        return bool(re.match(r"^\+?[1-9]\d{6,14}$", phone))
