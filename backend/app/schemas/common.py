from datetime import UTC, datetime
from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class APIErrorDetail(BaseModel):
    field: str | None = None
    issue: str


class APIError(BaseModel):
    code: str = "ERROR"
    message: str
    details: list[APIErrorDetail] | None = None


class APIMeta(BaseModel):
    request_id: str | None = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    total_count: int | None = None
    page: int | None = None
    page_size: int | None = None


class APIResponse(BaseModel, Generic[T]):
    model_config = ConfigDict(from_attributes=True)

    success: bool = True
    data: T | None = None
    error: APIError | None = None
    meta: APIMeta = Field(default_factory=APIMeta)
