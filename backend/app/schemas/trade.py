from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.tag import TagResponse


class ManualTradeCreate(BaseModel):
    account_id: str
    date: datetime
    result: Literal["WIN", "LOSS", "TRAILING_SL"]
    net_pnl: float
    logic: str | None = None
    symbol: str | None = None


class TradeUpdate(BaseModel):
    close_time: datetime | None = None
    date: datetime | None = None
    result: Literal["WIN", "LOSS", "TRAILING_SL"] | None = None
    net_pnl: float | None = None
    symbol: str | None = None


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


class TradeFilterParams(BaseModel):
    account_id: str
    start_date: datetime | None = None
    end_date: datetime | None = None
    symbol: str | None = None
    trade_type: str | None = None  # BUY, SELL
    outcome: str | None = None  # WIN, LOSS, BREAKEVEN
    tag_id: str | None = None
    search: str | None = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=50, ge=1, le=500)
    sort_by: str = Field(default="close_time")
    sort_order: str = Field(default="desc")  # asc, desc
