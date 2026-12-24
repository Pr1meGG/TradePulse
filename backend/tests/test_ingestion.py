import io
from datetime import datetime, time, timedelta

import openpyxl

from app.ingestion.custom_journal_parser import CustomJournalParser, _comments
from app.ingestion.detector import ParserDetector
from app.ingestion.mt4_mt5_parser import MT4MT5Parser
from app.ingestion.normalizer import ValueNormalizer
from app.ingestion.validator import RowValidator


def test_parser_detector(synthetic_mt_xlsx: bytes):
    with open("tests/fixtures/sanitized_mt_trades.csv", "rb") as f:
        content_csv = f.read()

    parser_xlsx = ParserDetector.detect_parser(synthetic_mt_xlsx, "trades.xlsx")
    assert parser_xlsx is not None
    assert isinstance(parser_xlsx, MT4MT5Parser)

    parser_csv = ParserDetector.detect_parser(content_csv, "trades.csv")
    assert parser_csv is not None
    assert isinstance(parser_csv, MT4MT5Parser)

    # Unknown file extension / content
    assert ParserDetector.detect_parser(b"random text", "readme.txt") is None


def test_custom_journal_parser_detection_and_parsing():
    content = b"DATE,DAY,P/L,RESULT,P/L IN Rs\n2025-05-30,Friday,profit,target,33.48\n2025-05-30,Friday,loss,sl,-2.55\n"
    parser = CustomJournalParser()
    assert parser.can_parse(content, "journal.csv")

    result = parser.parse(content, "journal.csv", "UTC")
    assert result.total_rows == 2
    assert result.valid_rows == 2
    assert result.candidates[0].net_pnl == 33.48
    assert result.candidates[1].net_pnl == -2.55


def _journal_workbook() -> bytes:
    wb = openpyxl.Workbook()
    main = wb.active
    main.title = "journal"
    for row in [
        ["DATE", "DAY", "P/L", "RESULT ", "P/L IN Rs"],
        [datetime(2025, 12, 29), "monday", "profit", "target ", 10, "short radar "],
        [None, "Monday", "loss", "sl", -5, "long at support", "late entry"],
        [None, "tuesday", "loss", "trailing sl", -1],
        [31, "wed", "loss", "bep", -2],
        ["February "],
        [27, "fri", "profit", "target", 3],
        [None, None, None, None, 0],
        [30, "mon", "profit", "target", 4],
        ["march"],
        [31, "tue", "loss", "sl", -4],
        [3, "mon", "loss", "sl", -6],
    ]:
        main.append(row)
    other = wb.create_sheet("crypto")
    other.append(["DATE", "DAY", "P/L", "RESULT", "P/L IN Rs"])
    other.append([datetime(2025, 10, 31), "fri", "loss", "sl", -7])
    other.append([2, "sun", "profit", "target", 8, "long"])
    expenses = wb.create_sheet("money")
    expenses.append(["DATE", "DAILY EXPENSES", "PARTICULARS", None, "P/L"])
    expenses.append([datetime(2025, 10, 1), 20, "tea", None, 99])
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def test_custom_journal_workbook_dates_results_and_notes():
    result = CustomJournalParser().parse(_journal_workbook(), "journal.xlsx", "UTC")
    rows = {
        (c.raw_payload["sheet"], c.row_number): c for c in result.candidates
    }
    dates = {k: c.close_time.strftime("%Y-%m-%d") for k, c in rows.items() if c.close_time}

    assert dates == {
        ("journal", 2): "2025-12-29",
        ("journal", 3): "2025-12-29",  # blank: same day
        ("journal", 4): "2025-12-30",  # blank: on to the weekday named
        ("journal", 5): "2025-12-31",  # not clamped to the 28th
        ("journal", 7): "2026-02-27",  # a month heading rolls the year over
        ("journal", 11): "2026-03-31",
        ("journal", 12): "2026-04-03",  # a lower day number starts the next month
        ("crypto", 2): "2025-10-31",
        ("crypto", 3): "2025-11-02",
    }
    assert not rows[("journal", 9)].is_valid  # 30 February
    assert rows[("journal", 2)].close_time < rows[("journal", 3)].close_time

    first, second, _, bep = (rows[("journal", n)] for n in (2, 3, 4, 5))
    assert (first.result, first.strategy, first.trade_type) == ("TP", "radar", "SELL")
    assert (second.result, second.strategy, second.trade_type) == ("SL", None, "BUY")
    assert second.notes == "Long at support\nLate entry"
    assert rows[("journal", 4)].result == "TRAILING_SL"
    assert (bep.result, bep.notes) == (None, "Result: BEP")
    assert rows[("crypto", 3)].notes == "Long\nSheet: crypto"
    assert any("row 12" in warning for warning in result.warnings)


async def test_journal_import_keeps_result_strategy_and_notes(client):
    account = await client.post(
        "/api/v1/accounts",
        json={"name": "Journal", "currency": "INR", "source_timezone": "Asia/Kolkata"},
    )
    account_id = account.json()["data"]["id"]
    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("journal.xlsx", _journal_workbook())},
    )
    batch = preview.json()["data"]
    assert (batch["valid_rows"], batch["invalid_rows"]) == (9, 1)
    await client.post(f"/api/v1/imports/{batch['batch_id']}/commit?account_id={account_id}")

    trades = (await client.get(f"/api/v1/trades?account_id={account_id}&strategy=radar")).json()
    [trade] = trades["data"]
    assert trade["result"] == "TP"
    assert trade["annotation"]["notes"] == "Short radar"


def test_row_validator_catches_invalid_rows():
    now = datetime.now()

    # Valid candidate
    errors = RowValidator.validate_candidate(
        ticket="12345",
        symbol="XAUUSD",
        trade_type="BUY",
        quantity=0.1,
        open_time=now,
        open_price=2000.0,
        close_time=now + timedelta(minutes=10),
        close_price=2010.0,
        gross_pnl=10.0,
        net_pnl=10.0,
    )
    assert len(errors) == 0

    # Missing ticket
    errors = RowValidator.validate_candidate(
        ticket="",
        symbol="XAUUSD",
        trade_type="BUY",
        quantity=0.1,
        open_time=now,
        open_price=2000.0,
        close_time=now + timedelta(minutes=10),
        close_price=2010.0,
        gross_pnl=10.0,
        net_pnl=10.0,
    )
    assert any("Ticket identifier is missing" in e for e in errors)

    # Invalid quantity <= 0
    errors = RowValidator.validate_candidate(
        ticket="12345",
        symbol="XAUUSD",
        trade_type="BUY",
        quantity=-0.5,
        open_time=now,
        open_price=2000.0,
        close_time=now + timedelta(minutes=10),
        close_price=2010.0,
        gross_pnl=10.0,
        net_pnl=10.0,
    )
    assert any("Invalid quantity" in e for e in errors)

    # Invalid prices <= 0
    errors = RowValidator.validate_candidate(
        ticket="12345",
        symbol="XAUUSD",
        trade_type="BUY",
        quantity=0.1,
        open_time=now,
        open_price=-10.0,
        close_time=now + timedelta(minutes=10),
        close_price=0.0,
        gross_pnl=10.0,
        net_pnl=10.0,
    )
    assert any("Invalid open price" in e for e in errors)
    assert any("Invalid close price" in e for e in errors)

    # Close time before open time
    errors = RowValidator.validate_candidate(
        ticket="12345",
        symbol="XAUUSD",
        trade_type="BUY",
        quantity=0.1,
        open_time=now,
        open_price=2000.0,
        close_time=now - timedelta(minutes=10),
        close_price=2010.0,
        gross_pnl=10.0,
        net_pnl=10.0,
    )
    assert any("cannot be before open time" in e for e in errors)

    # Invalid trade type
    errors = RowValidator.validate_candidate(
        ticket="12345",
        symbol="XAUUSD",
        trade_type="INVALID_TYPE",
        quantity=0.1,
        open_time=now,
        open_price=2000.0,
        close_time=now + timedelta(minutes=10),
        close_price=2010.0,
        gross_pnl=10.0,
        net_pnl=10.0,
    )
    assert any("Invalid trade type" in e for e in errors)


def test_value_normalizer():
    # Parse dates with dots
    dt = ValueNormalizer.parse_datetime("2025.05.30 14:30:00", "UTC")
    assert dt is not None
    assert dt.year == 2025
    assert dt.month == 5
    assert dt.day == 30

    # Currency strings to floats
    assert ValueNormalizer.parse_float("$101.40") == 101.40
    assert ValueNormalizer.parse_float("-₹68.86") == -68.86
    assert ValueNormalizer.parse_float("1,250.50") == 1250.50
    assert ValueNormalizer.parse_float("invalid", default=0.0) == 0.0

    # Trade types
    assert ValueNormalizer.parse_trade_type("buy") == "BUY"
    assert ValueNormalizer.parse_trade_type("short") == "SELL"
    assert ValueNormalizer.parse_trade_type("SELL LIMIT") is None
    assert ValueNormalizer.parse_trade_type("unknown") is None

    # Symbols
    assert ValueNormalizer.parse_symbol("xauusd.pro") == "XAUUSD"
    assert ValueNormalizer.parse_symbol("eurusd_i") == "EURUSD"
    assert ValueNormalizer.parse_symbol(None) == "UNKNOWN"

    # Optional float for swap and optional fields
    assert ValueNormalizer.parse_optional_float(None) is None
    assert ValueNormalizer.parse_optional_float("") is None
    assert ValueNormalizer.parse_optional_float("   ") is None
    assert ValueNormalizer.parse_optional_float("invalid") is None
    assert ValueNormalizer.parse_optional_float(0.0) == 0.0
    assert ValueNormalizer.parse_optional_float("0.0") == 0.0
    assert ValueNormalizer.parse_optional_float("$0.00") == 0.0
    assert ValueNormalizer.parse_optional_float("-1.50") == -1.50


def test_swap_semantics_absence_yields_none(synthetic_mt_xlsx: bytes):
    """Verify that MT4/MT5 files without a Swap column produce swap=None for all candidates."""
    parser = MT4MT5Parser()
    result = parser.parse(synthetic_mt_xlsx, "sanitized_mt_trades.xlsx", "UTC")
    assert result.valid_rows == 135
    for candidate in result.candidates:
        assert candidate.swap is None, f"Expected swap to be None for ticket {candidate.ticket}"


def test_swap_semantics_presence_preserves_values():
    """Verify that when a Swap column is explicitly present with 0.0 or non-zero, it is preserved."""
    csv_with_swap = (
        b"Ticket,Open Time,Type,Size,Item,Open Price,S / L,T / P,Close Time,Close Price,Commission,Taxes,Swap,Profit\n"
        b"1001,2025.05.14 10:00:00,buy,0.10,XAUUSD,2350.00,0.00,0.00,2025.05.14 11:00:00,2360.00,-0.50,0.00,0.00,10.00\n"
        b"1002,2025.05.14 10:00:00,buy,0.10,XAUUSD,2350.00,0.00,0.00,2025.05.14 11:00:00,2360.00,-0.50,0.00,-2.50,10.00\n"
    )

    parser = MT4MT5Parser()
    result = parser.parse(csv_with_swap, "trades_with_swap.csv", "UTC")
    assert result.valid_rows == 2
    assert result.candidates[0].swap == 0.0
    assert result.candidates[0].net_pnl == 9.50  # 10.00 - 0.50 + 0.00 + 0.00
    assert result.candidates[1].swap == -2.50
    assert result.candidates[1].net_pnl == 7.00  # 10.00 - 0.50 + 0.00 - 2.50


def test_comments_are_read_from_every_column_and_tidied():
    row = [None] * 5 + ["  long  radar ,  fomo ", time(2, 38), None, "1:2.5", "june ", "late"]
    assert _comments(row) == ["Long radar, fomo", "2:38", "Risk to reward 1:2.5", "Late"]
    assert _comments(row[:5]) == []


def test_journal_dates_typed_as_text_are_read_not_inherited():
    wb = openpyxl.Workbook()
    sheet = wb.active
    for row in [
        ["DATE", "DAY", "P/L", "RESULT", "P/L IN Rs"],
        [datetime(2025, 1, 6), "mon", "profit", "target", 500],
        ["15/01/2025", None, "loss", "sl", -200],
        ["20/01/2025", "mon", "loss", "sl", -100],
        ["not a date", "tue", "loss", "sl", -50],
        [9876543210123, "wed", "loss", "sl", -25],
    ]:
        sheet.append(row)
    buffer = io.BytesIO()
    wb.save(buffer)

    result = CustomJournalParser().parse(buffer.getvalue(), "journal.xlsx", "UTC")
    rows = {c.row_number: c for c in result.candidates}

    assert not result.errors
    assert {n: rows[n].close_time.strftime("%Y-%m-%d") for n in (2, 3, 4)} == {
        2: "2025-01-06",
        3: "2025-01-15",
        4: "2025-01-20",
    }
    assert not rows[5].is_valid  # unreadable text does not borrow the row above
    assert not rows[6].is_valid  # an absurd day number neither crashes nor truncates
