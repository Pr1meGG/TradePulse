from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class RawRecordPreview(BaseModel):
    row_number: int
    ticket: str | None = None
    open_time: datetime | str | None = None
    close_time: datetime | str | None = None
    symbol: str | None = None
    trade_type: str | None = None
    quantity: float | None = None
    open_price: float | None = None
    close_price: float | None = None
    net_pnl: float | None = None
    is_valid: bool = True
    is_duplicate: bool = False
    validation_errors: list[str] = []


class ImportPreviewResponse(BaseModel):
    batch_id: str
    filename: str
    parser_type: str
    total_rows: int
    valid_rows: int
    duplicate_rows: int
    invalid_rows: int
    preview_trades: list[RawRecordPreview] = []
    warnings: list[str] = []
    sample_errors: list[dict[str, Any]] = []


class ImportCommitResponse(BaseModel):
    batch_id: str
    imported_count: int
    skipped_duplicate_count: int = 0
    failed_count: int = 0
    status: str
    committed_at: datetime | None = None


class ImportBatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    account_id: str
    filename: str
    file_hash: str
    parser_type: str
    total_rows: int
    valid_rows: int
    duplicate_rows: int
    invalid_rows: int
    status: str
    created_at: datetime
    committed_at: datetime | None = None
    error_summary: dict[str, Any] | None = None
