import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.columns import UTCDateTime
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.account import Account
    from app.models.raw_record import RawImportRecord
    from app.models.trade import Trade


def generate_uuid() -> str:
    return str(uuid.uuid4())


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    account_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    parser_type: Mapped[str] = mapped_column(String(50), nullable=False)
    total_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    valid_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duplicate_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    invalid_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="PREVIEW"
    )  # 'PREVIEW', 'COMMITTED', 'FAILED'
    error_summary: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    committed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    # Relationships
    account: Mapped["Account"] = relationship("Account", back_populates="import_batches")
    trades: Mapped[list["Trade"]] = relationship("Trade", back_populates="import_batch")
    raw_records: Mapped[list["RawImportRecord"]] = relationship(
        "RawImportRecord", back_populates="batch", cascade="all, delete-orphan"
    )
