from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.columns import UTCDateTime
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.trade import Trade


class TradeAnnotation(Base):
    __tablename__ = "trade_annotations"

    trade_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("trades.id", ondelete="CASCADE"),
        primary_key=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    mistake_category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )

    __table_args__ = (CheckConstraint("rating >= 1 AND rating <= 5", name="check_valid_rating"),)

    # Relationships
    trade: Mapped["Trade"] = relationship("Trade", back_populates="annotation")
