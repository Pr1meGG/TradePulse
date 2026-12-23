from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.trade_integrity import (
    EXIT_RESULTS,
    PLACEHOLDER_TRADE_FIELDS,
    is_legacy_custom_journal_placeholder,
    normalize_strategy,
    validate_decimal_number,
)
from app.schemas.tag import TagResponse

ManualResultValue = Literal["TP", "SL", "TRAILING_SL", "MANUAL_CLOSE", "WIN", "LOSS"]
ResultFilterValue = Literal["TP", "SL", "TRAILING_SL", "MANUAL_CLOSE", "UNCLASSIFIED"]


def _normalize_trade_type(value: object) -> object:
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip().upper()
        return cleaned if cleaned else None
    return value


def _normalize_symbol(value: object) -> object:
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip().upper()
        return cleaned if cleaned else None
    return value


def _sensible_year(value: datetime) -> datetime:
    if not 1990 <= value.year <= 2100:
        raise ValueError("the year must be between 1990 and 2100")
    return value


TradeDate = Annotated[datetime, AfterValidator(_sensible_year)]


class ManualTradeCreate(BaseModel):
    account_id: str
    symbol: str | None = Field(default=None, max_length=50)
    trade_type: Literal["BUY", "SELL"] | None = None
    quantity: float | None = None
    net_pnl: float
    strategy: str | None = Field(default=None, max_length=100)
    result: ManualResultValue
    # Legacy dated payload fields (kept for backward compatibility)
    date: TradeDate | None = None
    logic: str | None = None
    tag_ids: list[str] = Field(default_factory=list, max_length=50)
    # Explicit demo exclusion marker (forces is_progress_eligible=False when True)
    is_demo: bool = False

    @field_validator("symbol", mode="before")
    @classmethod
    def validate_symbol(cls, v: object) -> object:
        return _normalize_symbol(v)

    @field_validator("trade_type", mode="before")
    @classmethod
    def validate_trade_type(cls, v: object) -> object:
        return _normalize_trade_type(v)

    @field_validator("strategy", mode="before")
    @classmethod
    def validate_strategy(cls, v: object) -> object:
        if v is None:
            return None
        if isinstance(v, str):
            return normalize_strategy(v)
        raise ValueError("strategy must be a string")

    @field_validator("quantity", mode="before")
    @classmethod
    def validate_quantity(cls, v: object) -> float | None:
        if v is None:
            return None
        return validate_decimal_number(
            v, max_decimals=4, field_name="quantity", positive_only=True
        )

    @field_validator("net_pnl", mode="before")
    @classmethod
    def validate_net_pnl(cls, v: object) -> float:
        return validate_decimal_number(
            v, max_decimals=2, field_name="net_pnl", positive_only=False
        )

    @model_validator(mode="after")
    def validate_contract_mode(self) -> "ManualTradeCreate":
        is_legacy_dated = self.date is not None and self.result in {"WIN", "LOSS"}
        is_legacy_trailing_sl = (
            self.date is not None
            and self.result == "TRAILING_SL"
            and self.trade_type is None
            and self.quantity is None
            and self.strategy is None
        )
        if is_legacy_dated or is_legacy_trailing_sl:
            return self

        # New six-field manual trade contract
        missing: list[str] = []
        if not self.symbol:
            missing.append("symbol")
        if self.trade_type is None:
            missing.append("trade_type")
        if self.quantity is None:
            missing.append("quantity")
        if not self.strategy:
            missing.append("strategy")
        if missing:
            raise ValueError(
                f"Missing required field(s) for manual trade: {', '.join(missing)}"
            )
        if self.result not in EXIT_RESULTS:
            raise ValueError(
                "result must be one of TP, SL, TRAILING_SL, MANUAL_CLOSE"
            )
        return self

    def is_eligible_six_field_create(self) -> bool:
        """True only for genuine six-field manual creates (never legacy dated payloads)."""
        is_legacy_dated = self.date is not None and self.result in {"WIN", "LOSS"}
        is_legacy_trailing_sl = (
            self.date is not None
            and self.result == "TRAILING_SL"
            and self.trade_type is None
            and self.quantity is None
            and self.strategy is None
        )
        if is_legacy_dated or is_legacy_trailing_sl:
            return False
        return (
            not self.is_demo
            and bool(self.symbol)
            and self.trade_type in {"BUY", "SELL"}
            and self.quantity is not None
            and self.quantity > 0
            and bool(self.strategy)
            and self.result in EXIT_RESULTS
        )


class TradeUpdate(BaseModel):
    close_time: TradeDate | None = None
    date: TradeDate | None = None
    result: ManualResultValue | None = None
    net_pnl: float | None = None
    symbol: str | None = Field(default=None, max_length=50)
    trade_type: Literal["BUY", "SELL"] | None = None
    quantity: float | None = None
    strategy: str | None = Field(default=None, max_length=100)
    is_demo: bool | None = None

    @field_validator("symbol", mode="before")
    @classmethod
    def validate_symbol(cls, v: object) -> object:
        return _normalize_symbol(v)

    @field_validator("trade_type", mode="before")
    @classmethod
    def validate_trade_type(cls, v: object) -> object:
        return _normalize_trade_type(v)

    @field_validator("strategy", mode="before")
    @classmethod
    def validate_strategy(cls, v: object) -> object:
        if v is None:
            return None
        if isinstance(v, str):
            return normalize_strategy(v)
        raise ValueError("strategy must be a string")

    @field_validator("quantity", mode="before")
    @classmethod
    def validate_quantity(cls, v: object) -> float | None:
        if v is None:
            return None
        return validate_decimal_number(
            v, max_decimals=4, field_name="quantity", positive_only=True
        )

    @field_validator("net_pnl", mode="before")
    @classmethod
    def validate_net_pnl(cls, v: object) -> float | None:
        if v is None:
            return None
        return validate_decimal_number(
            v, max_decimals=2, field_name="net_pnl", positive_only=False
        )


class TradeAnnotationUpdate(BaseModel):
    notes: str | None = None
    mistake_category: str | None = Field(None, max_length=100)
    rating: int | None = Field(None, ge=1, le=5)
    tag_ids: list[str] | None = None


class TradeAnnotationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    notes: str | None = None
    mistake_category: str | None = None
    rating: int | None = None
    updated_at: datetime


class TradeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    account_id: str
    import_batch_id: str | None = None
    ticket: str
    source: str = "IMPORT"
    result: str | None = None
    strategy: str | None = None
    is_progress_eligible: bool = False
    is_demo: bool = False
    symbol: str | None = None
    trade_type: str | None = None  # BUY or SELL
    quantity: float | None = None
    open_time: datetime | None = None
    open_price: float | None = None
    stop_loss: float | None = None
    take_profit: float | None = None
    close_time: datetime
    close_price: float | None = None
    duration_seconds: int | None = None
    commission: float | None = None
    taxes: float | None = None
    swap: float | None = None
    gross_pnl: float | None = None
    net_pnl: float
    pnl_percentage: float | None = None
    pips: float | None = None
    created_at: datetime
    updated_at: datetime
    tags: list[TagResponse] = Field(default_factory=list)
    annotation: TradeAnnotationResponse | None = None

    @field_validator("open_time", "close_time", mode="after")
    @classmethod
    def normalize_utc_timestamps(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None or value.utcoffset() is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

    @model_validator(mode="after")
    def strip_legacy_custom_journal_placeholders(self) -> "TradeResponse":
        if is_legacy_custom_journal_placeholder(
            symbol=self.symbol,
            ticket=self.ticket,
            source=self.source,
            quantity=self.quantity,
            open_price=self.open_price,
            close_price=self.close_price,
        ):
            for field in PLACEHOLDER_TRADE_FIELDS:
                setattr(self, field, None)
        return self


class TradeFilterParams(BaseModel):
    account_id: str
    start_date: datetime | None = None
    end_date: datetime | None = None
    symbol: str | None = None
    trade_type: str | None = None  # BUY, SELL
    result: str | None = None  # TP, SL, TRAILING_SL, MANUAL_CLOSE, UNCLASSIFIED
    strategy: str | None = None  # exact trimmed, case-insensitive match
    tag_id: str | None = None  # account-scoped
    search: str | None = None
    exclude_demo: bool = False
    page: int = Field(default=1, ge=1, le=1_000_000)
    page_size: int = Field(default=50, ge=1, le=500)
    sort_by: str = Field(default="close_time")
    sort_order: str = Field(default="desc")  # asc, desc
