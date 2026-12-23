import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.columns import UTCDateTime
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.capital_event import CapitalEvent
    from app.models.import_batch import ImportBatch
    from app.models.tag import Tag
    from app.models.trade import Trade


def generate_uuid() -> str:
    return str(uuid.uuid4())


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    broker: Mapped[str | None] = mapped_column(String(100), nullable=True)
    account_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="INR")
    source_timezone: Mapped[str] = mapped_column(String(50), nullable=False, default="UTC")
    initial_balance: Mapped[float | None] = mapped_column(Numeric(15, 2), nullable=True)
    plan: Mapped[str | None] = mapped_column(Text, nullable=True)  # Rules he trades by.
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )

    # Relationships
    trades: Mapped[list["Trade"]] = relationship(
        "Trade", back_populates="account", cascade="all, delete-orphan"
    )
    import_batches: Mapped[list["ImportBatch"]] = relationship(
        "ImportBatch", back_populates="account", cascade="all, delete-orphan"
    )
    tags: Mapped[list["Tag"]] = relationship(
        "Tag", back_populates="account", cascade="all, delete-orphan"
    )
    capital_events: Mapped[list["CapitalEvent"]] = relationship(
        "CapitalEvent", back_populates="account", cascade="all, delete-orphan"
    )
