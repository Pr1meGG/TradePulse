from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass
class NormalizedTradeCandidate:
    row_number: int
    ticket: str
    symbol: str | None
    trade_type: str | None  # 'BUY' or 'SELL'
    quantity: float | None
    open_time: datetime | None
    open_price: float | None
    stop_loss: float | None
    take_profit: float | None
    close_time: datetime | None
    close_price: float | None
    duration_seconds: int | None
    commission: float | None
    taxes: float | None
    gross_pnl: float | None
    net_pnl: float | None
    swap: float | None = None
    notes: str | None = None
    result: str | None = None  # One of EXIT_RESULTS, when the file says how it ended
    strategy: str | None = None
    pnl_percentage: float | None = None
    pips: float | None = None
    raw_payload: dict[str, Any] = field(default_factory=dict)
    is_valid: bool = True
    validation_errors: list[str] = field(default_factory=list)


@dataclass
class ParseResult:
    parser_type: str
    filename: str
    total_rows: int
    valid_rows: int
    invalid_rows: int
    candidates: list[NormalizedTradeCandidate]
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


class BaseTradeParser(ABC):
    @abstractmethod
    def can_parse(self, file_content: bytes, filename: str) -> bool:
        """Inspect file content/headers to determine if this parser can handle the file."""
        pass

    @abstractmethod
    def parse(
        self, file_content: bytes, filename: str, account_timezone: str = "UTC"
    ) -> ParseResult:
        """Parse raw file bytes into normalized trade candidates with validation status."""
        pass
