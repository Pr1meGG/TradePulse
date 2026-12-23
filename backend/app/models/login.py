from datetime import UTC, datetime

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.columns import UTCDateTime
from app.core.database import Base


def _now() -> datetime:
    return datetime.now(UTC)


class Login(Base):
    """The one person who may open this journal."""

    __tablename__ = "logins"

    # Always 1, so a second login cannot exist.
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False, default=1)
    login_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=_now, onupdate=_now
    )


class LoginSession(Base):
    __tablename__ = "login_sessions"

    # SHA-256 of the cookie, so a copy of this table signs nobody in.
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    login_ref: Mapped[int] = mapped_column(
        Integer, ForeignKey("logins.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)


class LoginAttempt(Base):
    __tablename__ = "login_attempts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    address: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    attempted_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, index=True
    )
