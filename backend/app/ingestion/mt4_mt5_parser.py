import csv
import io
from datetime import datetime
from typing import Any

import openpyxl

from app.ingestion.base import BaseTradeParser, NormalizedTradeCandidate, ParseResult
from app.ingestion.normalizer import ValueNormalizer
from app.ingestion.validator import RowValidator


class MT4MT5Parser(BaseTradeParser):
    """Parser for MetaTrader 4 and MetaTrader 5 Excel/CSV trade history reports."""

    HEADER_ALIASES: dict[str, list[str]] = {
        "ticket": ["ticket", "order", "position", "deal", "id", "#"],
        "open_time": ["open time", "time (open)", "open_time", "opentime"],
        "trade_type": ["type", "action", "direction", "cmd", "order type"],
        "quantity": ["size", "volume", "lots", "quantity", "amount"],
        "symbol": ["item", "symbol", "instrument", "asset", "pair"],
        "open_price": ["open price", "price (open)", "open_price", "open"],
        "stop_loss": ["s / l", "s/l", "sl", "stop loss", "stoploss"],
        "take_profit": ["t / p", "t/p", "tp", "take profit", "takeprofit"],
        "close_time": ["close time", "time (close)", "close_time", "closetime"],
        "close_price": ["close price", "price (close)", "close_price", "close"],
        "commission": ["commission", "comm", "fee", "fees"],
        "taxes": ["taxes", "tax"],
        "swap": ["swap", "rollover", "storage"],
        "profit": ["profit", "p/l", "pnl", "gross profit", "net profit"],
        "notes": ["comment", "comments", "notes", "description"],
    }

    def _normalize_header(self, raw_header: str) -> str | None:
        cleaned = str(raw_header).lower().strip().replace("_", " ")
        for canonical, aliases in self.HEADER_ALIASES.items():
            if cleaned in aliases or any(cleaned == a for a in aliases):
                return canonical
        return None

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
                content_str = file_content.decode("utf-8", errors="ignore")
                reader = csv.reader(io.StringIO(content_str))
                for row in reader:
                    normalized = [self._normalize_header(c) for c in row if c]
                    if "ticket" in normalized and (
                        "profit" in normalized or "symbol" in normalized
                    ):
                        return True
            else:
                wb = openpyxl.load_workbook(
                    io.BytesIO(file_content), data_only=True, read_only=True
                )
                for sheet in wb.worksheets:
                    for row in sheet.iter_rows(values_only=True, max_row=15):
                        if not row:
                            continue
                        normalized = [self._normalize_header(str(c)) for c in row if c is not None]
                        if "ticket" in normalized and (
                            "profit" in normalized or "symbol" in normalized
                        ):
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
            target_sheet = None
            header_map: dict[str, int] = {}
            header_row_index = -1

            # Search across all worksheets to locate the MT4/MT5 trade table
            for sheet in wb.worksheets:
                rows_list = list(sheet.iter_rows(values_only=True))
                for row_idx, row in enumerate(rows_list, start=1):
                    if not row or all(v is None for v in row):
                        continue

                    mapped: dict[str, int] = {}
                    for col_idx, cell_value in enumerate(row):
                        if cell_value is not None:
                            canonical = self._normalize_header(str(cell_value))
                            if canonical:
                                mapped[canonical] = col_idx

                    if "ticket" in mapped and (
                        "profit" in mapped or "open_price" in mapped or "symbol" in mapped
                    ):
                        header_map = mapped
                        header_row_index = row_idx
                        target_sheet = sheet
                        break

                if target_sheet is not None:
                    break

            if not target_sheet or not header_map:
                errors.append(
                    "Could not identify required MT4/MT5 table headers (e.g. Ticket, Open Time, Profit)"
                )
                return ParseResult(
                    parser_type="MT4/MT5 Excel Parser",
                    filename=filename,
                    total_rows=0,
                    valid_rows=0,
                    invalid_rows=0,
                    candidates=[],
                    errors=errors,
                )

            # Re-read data rows starting after header row
            all_rows = list(target_sheet.iter_rows(values_only=True))
            data_rows = all_rows[header_row_index:]

            for row_idx, row in enumerate(data_rows, start=header_row_index + 1):
                if not row or all(v is None for v in row):
                    continue

                candidate = self._process_row(row, header_map, row_idx, account_timezone)
                if candidate is not None:
                    candidates.append(candidate)

        except Exception as e:
            errors.append(f"Failed to parse Excel file: {str(e)}")

        valid_count = sum(1 for c in candidates if c.is_valid)
        invalid_count = len(candidates) - valid_count

        return ParseResult(
            parser_type="MT4/MT5 Excel Parser",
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

            header_map: dict[str, int] = {}
            header_row_index = -1

            for row_idx, row in enumerate(reader, start=1):
                if not row:
                    continue
                mapped: dict[str, int] = {}
                for col_idx, cell_value in enumerate(row):
                    if cell_value:
                        canonical = self._normalize_header(str(cell_value))
                        if canonical:
                            mapped[canonical] = col_idx

                if "ticket" in mapped and (
                    "profit" in mapped or "open_price" in mapped or "symbol" in mapped
                ):
                    header_map = mapped
                    header_row_index = row_idx
                    break

            if not header_map:
                errors.append("Could not identify required MT4/MT5 table headers in CSV")
                return ParseResult(
                    parser_type="MT4/MT5 CSV Parser",
                    filename=filename,
                    total_rows=0,
                    valid_rows=0,
                    invalid_rows=0,
                    candidates=[],
                    errors=errors,
                )

            data_rows = reader[header_row_index:]
            for row_idx, row in enumerate(data_rows, start=header_row_index + 1):
                if not row or all(not str(v).strip() for v in row):
                    continue
                candidate = self._process_row(row, header_map, row_idx, account_timezone)
                if candidate is not None:
                    candidates.append(candidate)

        except Exception as e:
            errors.append(f"Failed to parse CSV file: {str(e)}")

        valid_count = sum(1 for c in candidates if c.is_valid)
        invalid_count = len(candidates) - valid_count

        return ParseResult(
            parser_type="MT4/MT5 CSV Parser",
            filename=filename,
            total_rows=len(candidates),
            valid_rows=valid_count,
            invalid_rows=invalid_count,
            candidates=candidates,
            warnings=warnings,
            errors=errors,
        )

    def _process_row(
        self,
        row: list[Any] | tuple[Any, ...],
        header_map: dict[str, int],
        row_idx: int,
        account_timezone: str,
    ) -> NormalizedTradeCandidate | None:
        def get_val(key: str) -> Any:
            col = header_map.get(key)
            if col is not None and col < len(row):
                return row[col]
            return None

        raw_ticket = get_val("ticket")
        if raw_ticket is None:
            return None

        ticket_str = str(raw_ticket).strip()
        # Skip summary / balance / non-trade rows
        if not ticket_str or any(
            term in ticket_str.lower()
            for term in ["total", "summary", "balance", "deposit", "withdrawal", "closed p/l"]
        ):
            return None

        raw_type = get_val("trade_type")
        trade_type = ValueNormalizer.parse_trade_type(raw_type)

        raw_symbol = get_val("symbol")
        symbol = ValueNormalizer.parse_symbol(raw_symbol)

        quantity = ValueNormalizer.parse_float(get_val("quantity"), default=0.0)
        open_price = ValueNormalizer.parse_float(get_val("open_price"), default=0.0)
        close_price = ValueNormalizer.parse_float(get_val("close_price"), default=0.0)
        stop_loss = ValueNormalizer.parse_float(get_val("stop_loss"), default=0.0)
        take_profit = ValueNormalizer.parse_float(get_val("take_profit"), default=0.0)
        commission = ValueNormalizer.parse_float(get_val("commission"), default=0.0)
        taxes = ValueNormalizer.parse_float(get_val("taxes"), default=0.0)
        swap = ValueNormalizer.parse_optional_float(get_val("swap"))
        profit = ValueNormalizer.parse_float(get_val("profit"), default=0.0)
        notes = str(get_val("notes")).strip() if get_val("notes") else None

        open_time = ValueNormalizer.parse_datetime(get_val("open_time"), account_timezone)
        close_time = ValueNormalizer.parse_datetime(get_val("close_time"), account_timezone)

        duration_seconds = 0
        if open_time and close_time and close_time >= open_time:
            duration_seconds = int((close_time - open_time).total_seconds())

        gross_pnl = round(profit, 2)
        swap_num = swap if swap is not None else 0.0
        net_pnl = round(profit + commission + taxes + swap_num, 2)

        # Build raw payload for auditing
        raw_payload = {
            canonical: (str(row[col]) if col < len(row) and row[col] is not None else None)
            for canonical, col in header_map.items()
        }

        # Run validation
        validation_errors = RowValidator.validate_candidate(
            ticket=ticket_str,
            symbol=symbol,
            trade_type=trade_type,
            quantity=quantity,
            open_time=open_time,
            open_price=open_price,
            close_time=close_time,
            close_price=close_price,
            gross_pnl=gross_pnl,
            net_pnl=net_pnl,
        )

        is_valid = len(validation_errors) == 0

        # Fallback times so candidate dataclass is always safely formed
        safe_open_time = open_time or datetime.now()
        safe_close_time = close_time or datetime.now()

        return NormalizedTradeCandidate(
            row_number=row_idx,
            ticket=ticket_str,
            symbol=symbol,
            trade_type=trade_type,
            quantity=quantity,
            open_time=safe_open_time,
            open_price=open_price,
            stop_loss=stop_loss,
            take_profit=take_profit,
            close_time=safe_close_time,
            close_price=close_price,
            duration_seconds=duration_seconds,
            commission=commission,
            taxes=taxes,
            swap=swap,
            gross_pnl=gross_pnl,
            net_pnl=net_pnl,
            notes=notes,
            raw_payload=raw_payload,
            is_valid=is_valid,
            validation_errors=validation_errors,
        )
