import pandas as pd
import re
from typing import Dict, Tuple
from app.config import settings

class ExcelProcessor:
    @staticmethod
    def normalize_panchayat_name(name: str) -> str:
        if not name:
            return ""
        # Lowercase
        n = name.lower()
        # Ignore commas, periods, punctuation
        n = re.sub(r'[.,\/#!$%\^&\*;:{}=\-_`~()\'"]', '', n)
        # Collapse repeated spaces and trim
        n = re.sub(r'\s+', ' ', n).strip()
        return n

    @classmethod
    def load_contacts_index(cls, filepath: str) -> Tuple[Dict[str, str], int, int]:
        """
        Loads the active Panchayat Secretary Excel file and creates an in-memory dictionary lookup index:
        Normalized Gram Panchayat Name -> Panchayat Secretary Mobile Number
        Returns:
        - index: Dict[str, str] mapping normalized GP name to mobile number
        - total_contacts: Total valid parsed rows
        - duplicate_count: Count of duplicate names encountered and skipped
        """
        df = pd.read_excel(filepath)
        
        # Normalize column headers for lookup matching
        raw_columns = list(df.columns)
        normalized_columns = [str(col).strip().lower() for col in df.columns]
        
        # Configuration target columns
        target_name_norm = settings.SECRETARY_NAME_COLUMN.strip().lower()
        target_phone_norm = settings.SECRETARY_PHONE_COLUMN.strip().lower()
        
        name_col_idx = -1
        phone_col_idx = -1
        
        # 1. Look for Panchayat Name column
        for idx, col_norm in enumerate(normalized_columns):
            if col_norm == target_name_norm:
                name_col_idx = idx
                break
        if name_col_idx == -1:
            for idx, col_norm in enumerate(normalized_columns):
                if "grampanchayat" in col_norm or ("panchayat" in col_norm and "name" in col_norm) or "gpname" in col_norm:
                    name_col_idx = idx
                    break
        if name_col_idx == -1:
            for idx, col_norm in enumerate(normalized_columns):
                if "panchayat" in col_norm or "name" in col_norm:
                    name_col_idx = idx
                    break

        # 2. Look for Phone Number column
        for idx, col_norm in enumerate(normalized_columns):
            if col_norm == target_phone_norm:
                phone_col_idx = idx
                break
        if phone_col_idx == -1:
            for idx, col_norm in enumerate(normalized_columns):
                if "phone" in col_norm or "mobile" in col_norm or "contact" in col_norm or "number" in col_norm:
                    phone_col_idx = idx
                    break

        if name_col_idx == -1 or phone_col_idx == -1:
            raise ValueError(
                f"Excel directory is missing required columns. It must contain Name of Gram Panchayat and Mobile Number. Found columns: {raw_columns}"
            )
            
        name_col = raw_columns[name_col_idx]
        phone_col = raw_columns[phone_col_idx]
        
        index = {}
        duplicate_count = 0
        total_contacts = 0
        
        for _, row in df.iterrows():
            name_val = str(row[name_col]).strip()
            phone_val = str(row[phone_col]).strip()
            
            if not name_val or name_val.lower() == "nan" or not phone_val or phone_val.lower() == "nan":
                continue
                
            # Normalize Name Key using Secretary normalization rules
            normalized_name = cls.normalize_panchayat_name(name_val)
            if not normalized_name:
                continue
            
            # Format/clean Phone Number value (remove decimals if read as float, e.g. "9876543210.0")
            if phone_val.endswith(".0"):
                phone_val = phone_val[:-2]
                
            # Normalize phone (remove spaces, hyphens, parentheses)
            phone_val = re.sub(r"[\s\-\(\)]", "", phone_val)
            
            if normalized_name in index:
                duplicate_count += 1
                continue
                
            index[normalized_name] = phone_val
            total_contacts += 1
            
        return index, total_contacts, duplicate_count

    @staticmethod
    def validate_phone(phone: str) -> bool:
        """
        Validates E.164 compliance standard format:
        e.g. +919876543210, +15550192834, or standard 10+ digits numerical
        """
        return bool(re.match(r"^\+?[1-9]\d{6,14}$", phone))
