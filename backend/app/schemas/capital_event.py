from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.trade import TradeDate


class CapitalEventCreate(BaseModel):
    event_type: Literal["DEPOSIT", "WITHDRAWAL"]
    amount: float = Field(gt=0, lt=1e13, description="Amount must be greater than zero")
    event_date: TradeDate
    notes: str | None = Field(None, max_length=255)


class CapitalEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    account_id: str
    event_type: str
    amount: float
    event_date: datetime
    notes: str | None = None
    created_at: datetime
