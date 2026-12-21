import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Column, ForeignKey, String, Table, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.account import Account
    from app.models.trade import Trade


def generate_uuid() -> str:
    return str(uuid.uuid4())


trade_tags = Table(
    "trade_tags",
    Base.metadata,
    Column("trade_id", String(36), ForeignKey("trades.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", String(36), ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    account_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#3B82F6")

    # Unique tag name per account
    __table_args__ = (UniqueConstraint("account_id", "name", name="uq_account_tag_name"),)

    # Relationships
    account: Mapped["Account"] = relationship("Account", back_populates="tags")
    trades: Mapped[list["Trade"]] = relationship(
        "Trade", secondary=trade_tags, back_populates="tags"
    )
