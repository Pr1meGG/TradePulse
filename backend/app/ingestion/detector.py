from app.ingestion.base import BaseTradeParser
from app.ingestion.custom_journal_parser import CustomJournalParser
from app.ingestion.mt4_mt5_parser import MT4MT5Parser


class ParserDetector:
    """Detects and returns the appropriate parser for an uploaded trade export."""

    _parsers: list[BaseTradeParser] = [
        MT4MT5Parser(),
        CustomJournalParser(),
    ]

    @classmethod
    def detect_parser(cls, file_content: bytes, filename: str) -> BaseTradeParser | None:
        for parser in cls._parsers:
            if parser.can_parse(file_content, filename):
                return parser
        # Fallback to MT4MT5Parser if extension matches Excel/CSV
        lower = filename.lower()
        if lower.endswith(".xlsx") or lower.endswith(".xls") or lower.endswith(".csv"):
            return MT4MT5Parser()
        return None
