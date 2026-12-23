from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AccountCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    broker: str | None = Field(None, max_length=100)
    account_number: str | None = Field(None, max_length=100)
    currency: str = Field(default="INR", max_length=10)
    source_timezone: str = Field(default="UTC", max_length=50)
    initial_balance: float | None = Field(None, ge=0)


class AccountUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=100)
    broker: str | None = Field(None, max_length=100)
    account_number: str | None = Field(None, max_length=100)
    currency: str | None = Field(None, max_length=10)
    source_timezone: str | None = Field(None, max_length=50)
    initial_balance: float | None = Field(None, ge=0)
    plan: str | None = Field(None, max_length=2000)
    is_active: bool | None = None


class AccountResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    broker: str | None = None
    account_number: str | None = None
    currency: str
    source_timezone: str
    initial_balance: float | None = None
    plan: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    total_trades_count: int | None = None
