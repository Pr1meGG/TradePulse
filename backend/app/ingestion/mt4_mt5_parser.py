import csv
import io
from datetime import datetime
from typing import Any

from app.core.trade_integrity import TRADE_DECIMAL_BOUNDS
from app.ingestion.base import BaseTradeParser, NormalizedTradeCandidate, ParseResult
from app.ingestion.normalizer import ValueNormalizer
from app.ingestion.validator import RowValidator
from app.ingestion.workbook import FileTooBig, RowLimit, open_workbook

# Words in the type column of a row that is not a closed trade.
NOT_TRADES = ("balance", "credit", "deposit", "withdrawal", "limit", "stop")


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

    def _map_headers(self, row: list[Any] | tuple[Any, ...]) -> dict[str, int]:
        """Which column holds what, or nothing when this is not the heading of a trade table.

        MetaTrader's own reports head two columns "Price", and MT5 two "Time": opened, then closed.
        """
        mapped: dict[str, int] = {}
        for column, cell in enumerate(row):
            if cell is None or not str(cell).strip():
                continue
            plain = str(cell).strip().lower()
            if plain in ("time", "price"):
                name = f"open_{plain}" if f"open_{plain}" not in mapped else f"close_{plain}"
            else:
                name = self._normalize_header(str(cell))
            if name:
                mapped[name] = column
        found = "ticket" in mapped and {"profit", "open_price", "symbol"} & mapped.keys()
        return mapped if found else {}

    def _read_rows(
        self,
        rows: list[Any],
        header_map: dict[str, int],
        header_row: int,
        account_timezone: str,
        candidates: list[NormalizedTradeCandidate],
        warnings: list[str],
    ) -> None:
        body: list[tuple[int, Any]] = []
        for number, row in enumerate(rows[header_row:], start=header_row + 1):
            if self._map_headers(row):
                break  # The next table lists orders or open trades, not closed ones.
            if any(value is not None and str(value).strip() for value in row):
                body.append((number, row))

        dates = [header_map[name] for name in ("open_time", "close_time") if name in header_map]
        day_first, warning = ValueNormalizer.day_comes_first(
            row[column] for _, row in body for column in dates if column < len(row)
        )
        if warning:
            warnings.append(warning)

        skipped = 0
        for number, row in body:
            column = header_map.get("trade_type")
            kind = (
                str(row[column] or "").lower() if column is not None and column < len(row) else ""
            )
            if any(word in kind.split() for word in NOT_TRADES):
                skipped += 1
                continue
            candidate = self._process_row(row, header_map, number, account_timezone, day_first)
            if candidate is not None:
                candidates.append(candidate)
        if skipped:
            warnings.append(
                f"{skipped} row{'s' if skipped != 1 else ''} left out: deposits, credits and "
                "orders that never opened are not trades."
            )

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
                wb = open_workbook(file_content)
                for sheet in wb.worksheets:
                    for row in RowLimit().sheet(sheet, max_row=15):
                        if not row:
                            continue
                        normalized = [self._normalize_header(str(c)) for c in row if c is not None]
                        if "ticket" in normalized and (
                            "profit" in normalized or "symbol" in normalized
                        ):
                            return True
        except FileTooBig:
            raise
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
            wb = open_workbook(file_content)
            limit = RowLimit()
            all_rows: list[Any] = []
            header_map: dict[str, int] = {}
            header_row_index = -1

            # Search across all worksheets to locate the MT4/MT5 trade table
            for sheet in wb.worksheets:
                rows_list = list(limit.sheet(sheet))
                for row_idx, row in enumerate(rows_list, start=1):
                    if not row or all(v is None for v in row):
                        continue

                    mapped = self._map_headers(row)
                    if mapped:
                        header_map = mapped
                        header_row_index = row_idx
                        all_rows = rows_list
                        break

                if header_map:
                    break

            if not header_map:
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

            self._read_rows(
                all_rows, header_map, header_row_index, account_timezone, candidates, warnings
            )

        except FileTooBig:
            raise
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
            reader = list(RowLimit().rows(csv.reader(io.StringIO(content_str))))

            header_map: dict[str, int] = {}
            header_row_index = -1

            for row_idx, row in enumerate(reader, start=1):
                if not row:
                    continue
                mapped = self._map_headers(row)
                if mapped:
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

            self._read_rows(
                reader, header_map, header_row_index, account_timezone, candidates, warnings
            )

        except FileTooBig:
            raise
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
        day_first: bool,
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

        number_errors: list[str] = []

        def number(key: str, blank: float | None = 0.0) -> float | None:
            try:
                value = ValueNormalizer.read_number(get_val(key))
            except ValueError:
                label = key.replace("_", " ").capitalize()
                number_errors.append(f"{label} '{str(get_val(key))[:40]}' is not a number")
                return blank
            digits, decimals = TRADE_DECIMAL_BOUNDS.get(key, (15, 2))
            if value is not None and not abs(value) < 10 ** (digits - decimals):
                number_errors.append(f"{key.replace('_', ' ').capitalize()} is too large")
                return blank
            return blank if value is None else value

        quantity = number("quantity")
        open_price = number("open_price")
        close_price = number("close_price")
        stop_loss = number("stop_loss")
        take_profit = number("take_profit")
        commission = number("commission")
        taxes = number("taxes")
        swap = number("swap", blank=None)
        profit = number("profit", blank=None)
        notes = str(get_val("notes")).strip() if get_val("notes") else None

        open_time = ValueNormalizer.parse_datetime(
            get_val("open_time"), account_timezone, day_first
        )
        close_time = ValueNormalizer.parse_datetime(
            get_val("close_time"), account_timezone, day_first
        )

        duration_seconds = 0
        if open_time and close_time and close_time >= open_time:
            duration_seconds = int((close_time - open_time).total_seconds())

        gross_pnl = round(profit, 2) if profit is not None else None
        swap_num = swap if swap is not None else 0.0
        net_pnl = round(profit + commission + taxes + swap_num, 2) if profit is not None else None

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

        if trade_type is None:
            validation_errors = [e for e in validation_errors if "trade type" not in e]
            number_errors.append(f"Type '{str(raw_type)[:40]}' is not buy or sell")
        validation_errors = number_errors + validation_errors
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
