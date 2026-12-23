from datetime import datetime
from typing import Annotated
from zoneinfo import available_timezones

from pydantic import AfterValidator, BaseModel, ConfigDict, Field


def _known_timezone(value: str) -> str:
    if value not in available_timezones():
        raise ValueError(f"'{value}' is not a timezone")
    return value


Timezone = Annotated[str, AfterValidator(_known_timezone)]


class AccountCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    broker: str | None = Field(None, max_length=100)
    account_number: str | None = Field(None, max_length=100)
    currency: str = Field(default="INR", max_length=10)
    source_timezone: Timezone = Field(default="UTC", max_length=50)
    initial_balance: float | None = Field(None, ge=0, lt=1e13)


class AccountUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=100)
    broker: str | None = Field(None, max_length=100)
    account_number: str | None = Field(None, max_length=100)
    currency: str | None = Field(None, max_length=10)
    source_timezone: Timezone | None = Field(None, max_length=50)
    initial_balance: float | None = Field(None, ge=0, lt=1e13)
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
