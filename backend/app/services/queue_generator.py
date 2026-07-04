import datetime
from typing import Optional
from sqlalchemy.orm import Session
from app.models.settings import GoogleSheetConfiguration
from app.models.files import ExcelFiles, VoiceFiles
from app.models.queue import Queue
from app.models.logs import Logs
from app.models.history import QueueGenerationHistory
from app.services.sheet_processor import SheetProcessor
from app.services.excel_processor import ExcelProcessor

def parse_balance(val: str) -> Optional[float]:
    if not val:
        return None
    val_clean = val.strip().replace(",", "")
    if val_clean in ["-", "", "null", "none", "nan", "NULL"]:
        return None
    try:
        return float(val_clean)
    except ValueError:
        return None

class QueueGenerator:
    @staticmethod
    async def generate(db: Session, trigger_type: str = "manual") -> dict:
        """
        Coordinates the in-memory queue generation pipeline for Government Library Cess reminders:
        Google Sheet -> Temporary Candidate List -> Validation -> Name Normalization -> Secretary Lookup -> Queue Creation
        """
        start_time = datetime.datetime.utcnow()
        event_type = "Manual Queue" if trigger_type == "manual" else "Cron Job"
        
        # Log: Queue Generation Started
        log_start = Logs(
            recipient_name="System",
            phone_number="Internal",
            status="info",
            event_type=event_type,
            details="Queue generation started"
        )
        db.add(log_start)
        db.commit()
        
        # Load active configurations
        sheet_config = db.query(GoogleSheetConfiguration).first()
        if not sheet_config:
            raise ValueError("No Google Sheet configuration found. Configure the Sheet URL first.")
            
        active_excel = db.query(ExcelFiles).filter(ExcelFiles.is_active == True).first()
        if not active_excel:
            raise ValueError("No active Excel contact directory found. Please upload Panchayat Secretary directory first.")
            
        active_voice = db.query(VoiceFiles).filter(VoiceFiles.is_active == True).first()
        if not active_voice:
            raise ValueError("No active Voice Broadcast audio file found. Please upload an MP3 file.")

        # Step 1: Fetch Google Sheet and get in-memory candidate rows
        try:
            candidates = await SheetProcessor.fetch_and_parse(sheet_config.spreadsheet_url, sheet_config.sheet_name)
            
            # Log: Google Sheet Downloaded & Parsed
            log_download = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="info",
                event_type=event_type,
                details="Google Sheet downloaded"
            )
            db.add(log_download)
            
            log_parsed = Logs(
                recipient_name="System",
                phone_number="Internal",
                status="info",
                event_type=event_type,
                details="Google Sheet parsed"
            )
            db.add(log_parsed)
            
            # Log detected columns from first candidate metadata
            if candidates:
                log_gp_col = Logs(
                    recipient_name="System",
                    phone_number="Internal",
                    status="info",
                    event_type=event_type,
                    details=f"Detected Gram Panchayat column: '{candidates[0]['gp_col_name']}'"
                )
                db.add(log_gp_col)
                
                log_bal_col = Logs(
                    recipient_name="System",
                    phone_number="Internal",
                    status="info",
                    event_type=event_type,
                    details=f"Detected Balance column: '{candidates[0]['bal_col_name']}'"
                )
                db.add(log_bal_col)
                
            db.commit()
        except Exception as e:
            # Update sheet status to disconnected
            sheet_config.status = "disconnected"
            db.commit()
            
            # Log error
            log_entry = Logs(
                recipient_name="System Sheet Parser",
                phone_number="Internal",
                status="failed",
                event_type=event_type,
                details=f"Failed to fetch sheet content: {str(e)}"
            )
            db.add(log_entry)
            
            # Add failed history run
            history = QueueGenerationHistory(
                started_at=start_time,
                completed_at=datetime.datetime.utcnow(),
                generated_tasks=0,
                failed_tasks=0,
                trigger_type=trigger_type,
                status="failed"
            )
            db.add(history)
            db.commit()
            raise ValueError(f"Google Sheet fetch failed: {str(e)}")

        # Update sheet status to connected
        sheet_config.status = "connected"
        sheet_config.last_checked = datetime.datetime.utcnow()
        db.commit()

        # Step 2: Load active Excel directory index once in memory
        try:
            excel_index, _, _ = ExcelProcessor.load_contacts_index(active_excel.filepath)
        except Exception as e:
            log_entry = Logs(
                recipient_name="System Excel Loader",
                phone_number="Internal",
                status="failed",
                event_type=event_type,
                details=f"Failed to index Excel spreadsheet: {str(e)}"
            )
            db.add(log_entry)
            db.commit()
            raise ValueError(f"Excel file index failed: {str(e)}")

        # Track stats
        scanned_rows = 0
        queued_rows = 0
        skipped_rows = 0
        unmatched_rows = 0
        
        # Load existing pending/processing numbers in Queue to prevent duplicates
        existing_queue_phones = {
            q.phone for q in db.query(Queue).filter(Queue.status.in_(["pending", "processing"])).all()
        }
        
        # Process candidates sequentially in-memory
        for item in candidates:
            scanned_rows += 1
            try:
                gp_name = item["panchayat_name"]
                balance_str = item["balance_amount"]
                remarks = item["remarks"]
                source_row = item["source_row"]
                
                # Check balance: float parsing and validation
                balance = parse_balance(balance_str)
                if balance is not None and balance == 0.0:
                    skipped_rows += 1
                    
                    # Log skipped row because balance is zero
                    log = Logs(
                        recipient_name=gp_name,
                        phone_number="Internal",
                        status="info",
                        event_type=event_type,
                        details=f"Rows skipped: Balance = 0 for GP {gp_name}"
                    )
                    db.add(log)
                    continue
                
                # Process candidate for reminder generation (Balance is None or Balance > 0)
                if balance is None or balance > 0.0:
                    # Look up phone using clean normalized name key
                    normalized_gp = ExcelProcessor.normalize_panchayat_name(gp_name)
                    phone = excel_index.get(normalized_gp)
                    
                    if not phone:
                        unmatched_rows += 1
                        
                        # Store in Queue as skipped
                        skipped_item = Queue(
                            name=gp_name,
                            phone="UNKNOWN",
                            status="skipped",
                            source_row=source_row,
                            sheet_name=sheet_config.sheet_name,
                            voice_file_id=active_voice.id,
                            excel_file_id=active_excel.id
                        )
                        db.add(skipped_item)
                        
                        # Log Secretary Phone Missing warning
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number="UNKNOWN",
                            status="warning",
                            event_type=event_type,
                            details=f"Rows skipped: No phone mapped for GP {gp_name}"
                        )
                        db.add(log)
                        continue
                        
                    # Phone format validation
                    if not ExcelProcessor.validate_phone(phone):
                        unmatched_rows += 1
                        
                        skipped_item = Queue(
                            name=gp_name,
                            phone=phone,
                            status="skipped",
                            source_row=source_row,
                            sheet_name=sheet_config.sheet_name,
                            voice_file_id=active_voice.id,
                            excel_file_id=active_excel.id
                        )
                        db.add(skipped_item)
                        
                        # Log Secretary Phone Missing due to invalid format
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number=phone,
                            status="warning",
                            event_type=event_type,
                            details=f"Rows skipped: Invalid phone format for GP {gp_name} ({phone})"
                        )
                        db.add(log)
                        continue
                        
                    # Duplicate check: prevent queueing twice in the same batch
                    if phone in existing_queue_phones:
                        skipped_rows += 1
                        
                        skipped_item = Queue(
                            name=gp_name,
                            phone=phone,
                            status="skipped",
                            source_row=source_row,
                            sheet_name=sheet_config.sheet_name,
                            voice_file_id=active_voice.id,
                            excel_file_id=active_excel.id
                        )
                        db.add(skipped_item)
                        
                        log = Logs(
                            recipient_name=gp_name,
                            phone_number=phone,
                            status="info",
                            event_type=event_type,
                            details=f"Rows skipped: Duplicate phone '{phone}' for GP {gp_name}"
                        )
                        db.add(log)
                        continue
                        
                    # All checks passed: create pending queue item
                    new_item = Queue(
                        name=gp_name,
                        phone=phone,
                        status="pending",
                        source_row=source_row,
                        sheet_name=sheet_config.sheet_name,
                        voice_file_id=active_voice.id,
                        excel_file_id=active_excel.id
                    )
                    db.add(new_item)
                    existing_queue_phones.add(phone)
                    queued_rows += 1
                    
                    # Log Secretary Phone Matched & Queue Item Created
                    log = Logs(
                        recipient_name=gp_name,
                        phone_number=phone,
                        status="info",
                        event_type=event_type,
                        details=f"Contacts matched: GP {gp_name} ({phone})"
                    )
                    db.add(log)
                else:
                    # Skip negative balance
                    skipped_rows += 1
                    log = Logs(
                        recipient_name=gp_name,
                        phone_number="Internal",
                        status="info",
                        event_type=event_type,
                        details=f"Rows skipped: Negative balance for GP {gp_name}"
                    )
                    db.add(log)
                    
            except Exception as e:
                # Catch single-row errors and continue
                unmatched_rows += 1
                try:
                    gp_name_err = item.get("panchayat_name", "Unknown GP")
                    log_err = Logs(
                        recipient_name=gp_name_err,
                        phone_number="Error",
                        status="warning",
                        event_type=event_type,
                        details=f"Failed to process row {item.get('source_row', 'unknown')}: {str(e)}"
                    )
                    db.add(log_err)
                except:
                    pass

        # Record QueueGenerationHistory
        history = QueueGenerationHistory(
            started_at=start_time,
            completed_at=datetime.datetime.utcnow(),
            generated_tasks=queued_rows,
            failed_tasks=skipped_rows + unmatched_rows,
            trigger_type=trigger_type,
            status="success"
        )
        db.add(history)
        
        # Log: Queue Generation Completed
        log_end = Logs(
            recipient_name="System",
            phone_number="Internal",
            status="info",
            event_type=event_type,
            details=f"Queue generation completed. Added {queued_rows} items, skipped {skipped_rows + unmatched_rows}"
        )
        db.add(log_end)
        db.commit()
        
        return {
            "status": "success",
            "addedToQueue": queued_rows,
            "skippedRows": skipped_rows + unmatched_rows
        }
