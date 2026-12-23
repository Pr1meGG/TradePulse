import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Index, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.columns import UTCDateTime
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.account import Account


def generate_uuid() -> str:
    return str(uuid.uuid4())


class CapitalEvent(Base):
    __tablename__ = "capital_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    account_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(
        String(20), nullable=False
    )  # 'DEPOSIT' | 'WITHDRAWAL'
    amount: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False)
    event_date: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, index=True
    )
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=lambda: datetime.now(UTC),
    )

    __table_args__ = (
        Index("idx_capital_events_account_date", "account_id", "event_date"),
    )

    # Relationships
    account: Mapped["Account"] = relationship("Account", back_populates="capital_events")
