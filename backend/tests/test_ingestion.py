from datetime import datetime, timedelta

from app.ingestion.custom_journal_parser import CustomJournalParser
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
    assert ValueNormalizer.parse_trade_type("SELL LIMIT") == "SELL"
    assert ValueNormalizer.parse_trade_type("unknown") == "BUY"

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
        "Ticket,Open Time,Type,Size,Item,Open Price,S / L,T / P,Close Time,Close Price,Commission,Taxes,Swap,Profit\n"
        "1001,2025.05.14 10:00:00,buy,0.10,XAUUSD,2350.00,0.00,0.00,2025.05.14 11:00:00,2360.00,-0.50,0.00,0.00,10.00\n"
        "1002,2025.05.14 10:00:00,buy,0.10,XAUUSD,2350.00,0.00,0.00,2025.05.14 11:00:00,2360.00,-0.50,0.00,-2.50,10.00\n"
    ).encode("utf-8")

    parser = MT4MT5Parser()
    result = parser.parse(csv_with_swap, "trades_with_swap.csv", "UTC")
    assert result.valid_rows == 2
    assert result.candidates[0].swap == 0.0
    assert result.candidates[0].net_pnl == 9.50  # 10.00 - 0.50 + 0.00 + 0.00
    assert result.candidates[1].swap == -2.50
    assert result.candidates[1].net_pnl == 7.00  # 10.00 - 0.50 + 0.00 - 2.50

