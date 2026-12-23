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
    # LABEL describes a trade. HABIT is a behaviour whose cost is worth knowing.
    kind: Mapped[str] = mapped_column(
        String(10), nullable=False, default="LABEL", server_default="LABEL"
    )
    # Comma-separated words that mention the habit in a note.
    words: Mapped[str | None] = mapped_column(String(200), nullable=True)

    # Unique tag name per account
    __table_args__ = (UniqueConstraint("account_id", "name", name="uq_account_tag_name"),)

    # Relationships
    account: Mapped["Account"] = relationship("Account", back_populates="tags")
    trades: Mapped[list["Trade"]] = relationship(
        "Trade", secondary=trade_tags, back_populates="tags"
    )
