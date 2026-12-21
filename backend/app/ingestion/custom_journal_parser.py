import csv
import io
from datetime import datetime
from typing import Any

import openpyxl

from app.ingestion.base import BaseTradeParser, NormalizedTradeCandidate, ParseResult
from app.ingestion.normalizer import ValueNormalizer
from app.ingestion.validator import RowValidator


class CustomJournalParser(BaseTradeParser):
    """Parser for personal journal spreadsheets (DATE, DAY, P/L, RESULT, P/L IN ₹ / notes)."""

    def can_parse(self, file_content: bytes, filename: str) -> bool:
        lower_name = filename.lower()
        if not (
            lower_name.endswith(".xlsx")
            or lower_name.endswith(".xls")
            or lower_name.endswith(".csv")
        ):
            return False

        try:
            if lower_name.endswith(".csv"):
                content_str = file_content.decode("utf-8-sig", errors="ignore")
                reader = csv.reader(io.StringIO(content_str))
                for row in reader:
                    headers = [str(c).upper().strip() for c in row if c]
                    if any("P/L" in h for h in headers) and any("DATE" in h for h in headers):
                        return True
            else:
                wb = openpyxl.load_workbook(
                    io.BytesIO(file_content), data_only=True, read_only=True
                )
                for sheet in wb.worksheets:
                    for row in sheet.iter_rows(values_only=True, max_row=5):
                        if not row:
                            continue
                        headers = [str(c).upper().strip() for c in row if c is not None]
                        # Discard expense-only sheets
                        if any("DAILY EXPENSES" in h or "PARTICULARS" in h for h in headers):
                            continue
                        if any("P/L" in h for h in headers) and any("DATE" in h for h in headers):
                            return True
        except Exception:
            return False
        return False

    def parse(
        self, file_content: bytes, filename: str, account_timezone: str = "UTC"
    ) -> ParseResult:
        lower_name = filename.lower()
        if lower_name.endswith(".csv"):
            return self._parse_csv(file_content, filename, account_timezone)
        else:
            return self._parse_excel(file_content, filename, account_timezone)

    def _parse_excel(
        self, file_content: bytes, filename: str, account_timezone: str
    ) -> ParseResult:
        candidates: list[NormalizedTradeCandidate] = []
        warnings: list[str] = []
        errors: list[str] = []

        try:
            wb = openpyxl.load_workbook(io.BytesIO(file_content), data_only=True)
            target_sheets: list[Any] = []

            for sheet in wb.worksheets:
                is_expense = False
                has_pnl = False
                has_date = False
                for row in sheet.iter_rows(values_only=True, max_row=5):
                    if not row:
                        continue
                    headers = [str(c).upper().strip() for c in row if c is not None]
                    if any("DAILY EXPENSES" in h or "PARTICULARS" in h for h in headers):
                        is_expense = True
                        break
                    if any("P/L" in h for h in headers):
                        has_pnl = True
                    if any("DATE" in h for h in headers):
                        has_date = True

                if has_pnl and has_date and not is_expense:
                    target_sheets.append(sheet)

            if not target_sheets:
                # Default to active sheet if none explicitly matched
                if wb.active:
                    target_sheets.append(wb.active)

            if not target_sheets:
                errors.append("Workbook contains no readable trade journal sheets")
                return ParseResult(
                    parser_type="Custom Journal Parser",
                    filename=filename,
                    total_rows=0,
                    valid_rows=0,
                    invalid_rows=0,
                    candidates=[],
                    errors=errors,
                )

            current_year = 2025
            current_month = 5

            for sheet in target_sheets:
                for row_idx, row in enumerate(sheet.iter_rows(values_only=True), start=1):
                    if not row or all(v is None for v in row):
                        continue

                    col1 = str(row[0]).strip() if row[0] is not None else ""
                    month_map = {
                        "january": 1,
                        "february": 2,
                        "march": 3,
                        "april": 4,
                        "may": 5,
                        "june": 6,
                        "july": 7,
                        "august": 8,
                        "september": 9,
                        "october": 10,
                        "november": 11,
                        "december": 12,
                    }
                    if col1.lower() in month_map:
                        current_month = month_map[col1.lower()]
                        if current_month == 1 and current_month < 5:
                            current_year = 2026
                        continue

                    # Col 5 (index 4) is P/L
                    pnl_val = row[4] if len(row) > 4 else None
                    if pnl_val is None or not isinstance(pnl_val, (int, float)):
                        continue

                    pnl = float(pnl_val)
                    raw_date = row[0]
                    trade_date: datetime | None = None

                    if isinstance(raw_date, datetime):
                        trade_date = ValueNormalizer.parse_datetime(raw_date, account_timezone)
                        if trade_date:
                            current_year = trade_date.year
                            current_month = trade_date.month
                    elif isinstance(raw_date, (int, float)):
                        day_num = int(raw_date)
                        try:
                            trade_date = ValueNormalizer.parse_datetime(
                                datetime(
                                    current_year,
                                    current_month,
                                    min(max(1, day_num), 28),
                                    12,
                                    0,
                                    0,
                                ),
                                account_timezone,
                            )
                        except Exception:
                            trade_date = None

                    if trade_date is None:
                        trade_date = ValueNormalizer.parse_datetime(
                            datetime(current_year, current_month, 1, 12, 0, 0),
                            account_timezone,
                        )

                    ticket = f"JRNL_{sheet.title[:4].strip()}_{current_year}_{row_idx:04d}"
                    raw_dir = (
                        str(row[2]).strip().lower() if len(row) > 2 and row[2] is not None else ""
                    )
                    trade_type: str | None = None
                    if "sell" in raw_dir or "short" in raw_dir:
                        trade_type = "SELL"
                    elif "buy" in raw_dir or "long" in raw_dir:
                        trade_type = "BUY"
                    symbol = None

                    result_str = str(row[3]).strip() if len(row) > 3 and row[3] is not None else ""
                    note_str = str(row[5]).strip() if len(row) > 5 and row[5] is not None else ""
                    combined_notes = " | ".join(filter(None, [result_str, note_str])) or None

                    validation_errors = RowValidator.validate_candidate(
                        ticket=ticket,
                        symbol=symbol,
                        trade_type=trade_type,
                        quantity=None,
                        open_time=None,
                        open_price=None,
                        close_time=trade_date,
                        close_price=None,
                        gross_pnl=None,
                        net_pnl=pnl,
                        require_execution_fields=False,
                    )

                    candidate = NormalizedTradeCandidate(
                        row_number=row_idx,
                        ticket=ticket,
                        symbol=symbol,
                        trade_type=trade_type,
                        quantity=None,
                        open_time=None,
                        open_price=None,
                        stop_loss=None,
                        take_profit=None,
                        close_time=trade_date,
                        close_price=None,
                        duration_seconds=None,
                        commission=None,
                        taxes=None,
                        swap=None,
                        gross_pnl=None,
                        net_pnl=pnl,
                        notes=combined_notes,
                        raw_payload={
                            "sheet": sheet.title,
                            "row": row_idx,
                            "raw": [str(x) for x in row if x is not None],
                        },
                        is_valid=len(validation_errors) == 0,
                        validation_errors=validation_errors,
                    )
                    candidates.append(candidate)

        except Exception as e:
            errors.append(f"Failed to parse custom journal file: {str(e)}")

        valid_count = sum(1 for c in candidates if c.is_valid)
        invalid_count = len(candidates) - valid_count

        return ParseResult(
            parser_type="Custom Journal Parser",
            filename=filename,
            total_rows=len(candidates),
            valid_rows=valid_count,
            invalid_rows=invalid_count,
            candidates=candidates,
            warnings=warnings,
            errors=errors,
        )

    def _parse_csv(self, file_content: bytes, filename: str, account_timezone: str) -> ParseResult:
        candidates: list[NormalizedTradeCandidate] = []
        warnings: list[str] = []
        errors: list[str] = []

        try:
            content_str = file_content.decode("utf-8-sig", errors="ignore")
            reader = list(csv.reader(io.StringIO(content_str)))

            for row_idx, row in enumerate(reader[1:], start=2):
                if not row or all(not str(v).strip() for v in row):
                    continue

                raw_date = row[0].strip() if len(row) > 0 else ""
                trade_date = ValueNormalizer.parse_datetime(raw_date, account_timezone)
                pnl = (
                    ValueNormalizer.parse_optional_float(row[4])
                    if len(row) > 4
                    else (ValueNormalizer.parse_optional_float(row[2]) if len(row) > 2 else None)
                )

                ticket = f"JRNL_CSV_{row_idx:04d}"
                raw_dir = row[2].strip().lower() if len(row) > 4 else ""
                trade_type: str | None = None
                if "sell" in raw_dir or "short" in raw_dir:
                    trade_type = "SELL"
                elif "buy" in raw_dir or "long" in raw_dir:
                    trade_type = "BUY"
                symbol = None

                notes = row[3].strip() if len(row) > 3 else None

                validation_errors = RowValidator.validate_candidate(
                    ticket=ticket,
                    symbol=symbol,
                    trade_type=trade_type,
                    quantity=None,
                    open_time=None,
                    open_price=None,
                    close_time=trade_date,
                    close_price=None,
                    gross_pnl=None,
                    net_pnl=pnl,
                    require_execution_fields=False,
                )

                candidate = NormalizedTradeCandidate(
                    row_number=row_idx,
                    ticket=ticket,
                    symbol=symbol,
                    trade_type=trade_type,
                    quantity=None,
                    open_time=None,
                    open_price=None,
                    stop_loss=None,
                    take_profit=None,
                    close_time=trade_date,
                    close_price=None,
                    duration_seconds=None,
                    commission=None,
                    taxes=None,
                    swap=None,
                    gross_pnl=None,
                    net_pnl=pnl,
                    notes=notes,
                    raw_payload={"row": row_idx, "raw": row},
                    is_valid=len(validation_errors) == 0,
                    validation_errors=validation_errors,
                )
                candidates.append(candidate)

        except Exception as e:
            errors.append(f"Failed to parse custom journal CSV: {str(e)}")

        valid_count = sum(1 for c in candidates if c.is_valid)
        invalid_count = len(candidates) - valid_count

        return ParseResult(
            parser_type="Custom Journal Parser",
            filename=filename,
            total_rows=len(candidates),
            valid_rows=valid_count,
            invalid_rows=invalid_count,
            candidates=candidates,
            warnings=warnings,
            errors=errors,
        )
