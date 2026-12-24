import csv
import io
import re
from collections import Counter
from datetime import date, datetime, time, timedelta
from typing import Any

from app.analytics.sessions import resolve_account_timezone, to_account_local_time
from app.ingestion.base import BaseTradeParser, NormalizedTradeCandidate, ParseResult
from app.ingestion.normalizer import ValueNormalizer
from app.ingestion.validator import RowValidator
from app.ingestion.workbook import FileTooBig, RowLimit, open_workbook

_MONTHS = {
    name: number
    for number, name in enumerate(
        "january february march april may june july august september october november "
        "december".split(),
        start=1,
    )
}
_WEEKDAYS = {name: i for i, name in enumerate("mon tue wed thu fri sat sun".split())}

# Only words that clearly mean an exit. Others, such as "bep", stay in the notes.
_RESULT_WORDS = {
    "target": "TP",
    "tp": "TP",
    "sl": "SL",
    "stop loss": "SL",
    "trailing sl": "TRAILING_SL",
    "tsl": "TRAILING_SL",
    "manual close": "MANUAL_CLOSE",
}


def _text(row: Any, index: int) -> str:
    value = row[index] if len(row) > index else None
    return value.strip() if isinstance(value, str) else ""


def _comments(row: Any) -> list[str]:
    """His comments, from the columns after P/L. Month names there belong to a table of totals."""
    found = []
    for value in row[5:11]:
        if isinstance(value, time):
            value = f"{value.hour}:{value.minute:02d}"  # Excel reads "2:38" as a clock time.
        if isinstance(value, str) and value.strip() and value.strip().lower() not in _MONTHS:
            found.append(_tidy(value))
    return found


def _tidy(text: str) -> str:
    """His words with even spacing and a capital first letter."""
    text = " ".join(text.split()).replace(" ,", ",").strip(" ,")
    if re.match(r"1:\d", text):
        return f"Risk to reward {text}"
    return text[:1].upper() + text[1:]


def _exit_result(word: str) -> str | None:
    return _RESULT_WORDS.get(" ".join(word.lower().split()))


def _side(*texts: str) -> str | None:
    """The side named by a cell, or by the first word of a note."""
    for text in texts:
        match = re.match(r"(buy|long|sell|short)\b", text.strip(), re.IGNORECASE)
        if match:
            return "BUY" if match[1].lower() in ("buy", "long") else "SELL"
    return None


class JournalTickets:
    """Names a row by its day and amount, so it keeps its ticket when the sheet changes.

    A row number would not do: the same row of next month's file is another trade.
    """

    def __init__(self) -> None:
        self._seen: Counter[str] = Counter()

    def name(self, day: date | None, pnl: float | None, row: int) -> str:
        if day is None or pnl is None or not abs(pnl) < 1e13:
            return f"JRNL_ROW_{row:04d}"  # Not valid, so it is never imported.
        key = f"JRNL_{day:%Y%m%d}_{round(pnl * 100)}"
        self._seen[key] += 1  # Two equal trades on one day are two trades.
        return f"{key}_{self._seen[key]}"


class _JournalCalendar:
    """Follows the dates of a hand-kept sheet, where most rows give only the day.

    A blank date repeats the row above, or moves on to the weekday the row names.
    A month name, or a day number lower than the last one, starts a later month.
    """

    def __init__(self) -> None:
        self.year: int | None = None
        self.month = 0
        self.date: datetime | None = None

    def start_month(self, month: int) -> None:
        if self.year is not None and month < self.month:
            self.year += 1
        self.month = month
        self.date = None

    def read(self, cell: Any, weekday: int | None) -> datetime | None:
        if isinstance(cell, datetime):
            self.year, self.month = cell.year, cell.month
            self.date = datetime(cell.year, cell.month, cell.day)
        elif isinstance(cell, (int, float)):
            if self.year is None:
                return None
            if self.date and cell < self.date.day:
                self.start_month(self.month % 12 + 1)
            try:
                self.date = datetime(self.year, self.month, int(cell))
            except (ValueError, OverflowError):
                return None
        elif isinstance(cell, str) and cell.strip():
            # A date typed as text. One that cannot be read leaves the row undated
            # (so invalid) instead of quietly taking the date of the row above.
            parsed = ValueNormalizer.parse_datetime(cell, "UTC", day_first=True)
            if parsed is None:
                return None
            self.year, self.month = parsed.year, parsed.month
            self.date = datetime(parsed.year, parsed.month, parsed.day)
        elif self.date and weekday is not None:
            self.date += timedelta(days=(weekday - self.date.weekday()) % 7)
            self.year, self.month = self.date.year, self.date.month
        return self.date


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
                wb = open_workbook(file_content)
                for sheet in wb.worksheets:
                    for row in RowLimit().sheet(sheet, max_row=5):
                        if not row:
                            continue
                        headers = [str(c).upper().strip() for c in row if c is not None]
                        # Discard expense-only sheets
                        if any("DAILY EXPENSES" in h or "PARTICULARS" in h for h in headers):
                            continue
                        if any("P/L" in h for h in headers) and any("DATE" in h for h in headers):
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
            tickets = JournalTickets()
            target_sheets: list[Any] = []

            for sheet in wb.worksheets:
                is_expense = False
                has_pnl = False
                has_date = False
                for row in RowLimit().sheet(sheet, max_row=5):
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

            for sheet_index, sheet in enumerate(target_sheets):
                calendar = _JournalCalendar()
                previous_date: datetime | None = None
                same_day = 0
                odd_rows: list[int] = []
                for row_idx, row in enumerate(limit.sheet(sheet), start=1):
                    if not row or all(v is None for v in row):
                        continue

                    month = _MONTHS.get(_text(row, 0).lower())
                    if month:
                        calendar.start_month(month)
                        continue

                    # Read before looking at P/L: a dated row without one still moves the date on.
                    weekday = _WEEKDAYS.get(_text(row, 1).lower()[:3])
                    day = calendar.read(row[0], weekday)

                    # Col 5 (index 4) is P/L
                    pnl_val = row[4] if len(row) > 4 else None
                    if isinstance(pnl_val, str) and (
                        "P/L" in pnl_val.upper() or (row[0] is None and weekday is None)
                    ):
                        continue  # A heading, or a remark away from the trades.
                    unreadable = False
                    try:
                        pnl = ValueNormalizer.read_number(pnl_val)
                    except ValueError:
                        pnl, unreadable = None, True
                    if pnl is None and not unreadable:
                        continue
                    outcome, result_word = _text(row, 2), _text(row, 3)
                    if pnl == 0 and not outcome and not result_word:
                        continue  # A formula waiting for a trade.

                    if day and weekday is not None and day.weekday() != weekday:
                        odd_rows.append(row_idx)

                    # The sheet has no times. Seconds keep a day's trades in their order.
                    same_day = same_day + 1 if day == previous_date else 0
                    previous_date = day
                    trade_date = (
                        ValueNormalizer.parse_datetime(
                            day + timedelta(hours=12, seconds=same_day), account_timezone
                        )
                        if day
                        else None
                    )

                    ticket = tickets.name(day, pnl, row_idx)
                    comments = _comments(row)
                    trade_type = _side(outcome, *comments[:1])
                    symbol = None
                    result = _exit_result(result_word)
                    strategy = "radar" if any("radar" in c.lower() for c in comments) else None
                    lines = list(comments)
                    if result_word and not result:
                        word = "BEP" if result_word.lower() == "bep" else result_word
                        lines.append(f"Result: {word}")
                    if sheet_index:  # Tells the sheets of one workbook apart.
                        lines.append(f"Sheet: {sheet.title.strip()}")
                    combined_notes = "\n".join(lines) or None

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
                    if unreadable:
                        validation_errors.append(
                            f"The amount '{str(pnl_val)[:40]}' is not a number"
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
                        result=result,
                        strategy=strategy,
                        raw_payload={
                            "sheet": sheet.title,
                            "row": row_idx,
                            "raw": [str(x) for x in row if x is not None],
                        },
                        is_valid=len(validation_errors) == 0,
                        validation_errors=validation_errors,
                    )
                    candidates.append(candidate)

                if odd_rows:
                    warnings.append(
                        f"{sheet.title.strip()}: the date and weekday disagree on row "
                        f"{', '.join(map(str, odd_rows))}. The date was used."
                    )

        except FileTooBig:
            raise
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
            reader = list(RowLimit().rows(csv.reader(io.StringIO(content_str))))
            tickets = JournalTickets()
            zone = resolve_account_timezone(account_timezone)
            day_first, warning = ValueNormalizer.day_comes_first(row[0] for row in reader if row)
            if warning:
                warnings.append(warning)

            for row_idx, row in enumerate(reader[1:], start=2):
                if not row or all(not str(v).strip() for v in row):
                    continue

                raw_date = row[0].strip() if len(row) > 0 else ""
                trade_date = ValueNormalizer.parse_datetime(raw_date, account_timezone, day_first)
                pnl = (
                    ValueNormalizer.parse_optional_float(row[4])
                    if len(row) > 4
                    else (ValueNormalizer.parse_optional_float(row[2]) if len(row) > 2 else None)
                )

                day = to_account_local_time(trade_date, zone).date() if trade_date else None
                ticket = tickets.name(day, pnl, row_idx)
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
                    result=_exit_result(notes or ""),
                    raw_payload={"row": row_idx, "raw": row},
                    is_valid=len(validation_errors) == 0,
                    validation_errors=validation_errors,
                )
                candidates.append(candidate)

        except FileTooBig:
            raise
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
