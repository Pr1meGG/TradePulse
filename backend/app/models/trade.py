import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.tag import trade_tags

if TYPE_CHECKING:
    from app.models.account import Account
    from app.models.annotation import TradeAnnotation
    from app.models.import_batch import ImportBatch
    from app.models.tag import Tag


def generate_uuid() -> str:
    return str(uuid.uuid4())


class Trade(Base):
    __tablename__ = "trades"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    account_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    import_batch_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("import_batches.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    ticket: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    source: Mapped[str] = mapped_column(
        String(20), nullable=False, default="IMPORT", server_default="IMPORT", index=True
    )
    result: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    strategy: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    is_progress_eligible: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false(), index=True
    )
    is_demo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false(), index=True
    )
    symbol: Mapped[str | None] = mapped_column(String(50), nullable=True, index=True)
    trade_type: Mapped[str | None] = mapped_column(
        String(10), nullable=True, index=True
    )  # 'BUY' or 'SELL'
    quantity: Mapped[float | None] = mapped_column(Numeric(12, 4), nullable=True)
    open_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    open_price: Mapped[float | None] = mapped_column(Numeric(15, 5), nullable=True)
    stop_loss: Mapped[float | None] = mapped_column(Numeric(15, 5), nullable=True, default=None)
    take_profit: Mapped[float | None] = mapped_column(Numeric(15, 5), nullable=True, default=None)
    close_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    close_price: Mapped[float | None] = mapped_column(Numeric(15, 5), nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    commission: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True, default=None)
    taxes: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True, default=None)
    swap: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True, default=None)
    gross_pnl: Mapped[float | None] = mapped_column(Numeric(15, 2), nullable=True, default=None)
    net_pnl: Mapped[float] = mapped_column(Numeric(15, 2), nullable=False, index=True)
    pnl_percentage: Mapped[float | None] = mapped_column(Numeric(10, 4), nullable=True)
    pips: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )

    __table_args__ = (
        UniqueConstraint("account_id", "ticket", name="uq_account_ticket"),
        Index("idx_trades_account_close_time", "account_id", "close_time"),
        Index("idx_trades_account_symbol", "account_id", "symbol"),
        Index("idx_trades_account_net_pnl", "account_id", "net_pnl"),
    )

    # Relationships
    account: Mapped["Account"] = relationship("Account", back_populates="trades")
    import_batch: Mapped[Optional["ImportBatch"]] = relationship(
        "ImportBatch", back_populates="trades"
    )
    tags: Mapped[list["Tag"]] = relationship("Tag", secondary=trade_tags, back_populates="trades")
    annotation: Mapped[Optional["TradeAnnotation"]] = relationship(
        "TradeAnnotation",
        back_populates="trade",
        uselist=False,
        cascade="all, delete-orphan",
    )
