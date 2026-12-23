import ssl
import tempfile
import uuid
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import certifi
from sqlalchemy import event
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


settings = get_settings()

# The demo writes its made-up journal here at start-up, then reads it back read only.
DEMO_FILE = (
    Path(tempfile.mkdtemp(prefix="tradepulse-demo-")) / "demo.db"
    if settings.APP_MODE == "demo"
    else None
)


def postgres_options(database_url: str) -> dict[str, Any]:
    """Engine options for a hosted Postgres behind a connection pooler."""
    connect_args: dict[str, Any] = {
        # A pooler may give each transaction another connection, where a named statement
        # from the last one is missing or already taken.
        "statement_cache_size": 0,
        "prepared_statement_cache_size": 0,
        "prepared_statement_name_func": lambda: f"__asyncpg_{uuid.uuid4()}__",
    }
    if make_url(database_url).host not in {"localhost", "127.0.0.1", "::1"}:
        connect_args["ssl"] = ssl.create_default_context(cafile=certifi.where())
    # The host does the pooling. A serverless instance that sleeps would leave dead ones.
    return {"poolclass": NullPool, "connect_args": connect_args}


def make_engine(database_url: str) -> AsyncEngine:
    options = postgres_options(database_url) if database_url.startswith("postgresql") else {}
    # A failed statement is logged without its values, which can be someone's notes.
    return create_async_engine(
        database_url, echo=settings.DB_ECHO, future=True, hide_parameters=True, **options
    )


engine = make_engine(
    f"sqlite+aiosqlite:///file:{DEMO_FILE}?mode=ro&uri=true" if DEMO_FILE else settings.DATABASE_URL
)


def set_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
    """SQLite leaves these off by default, for each new connection."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    # Readers and the writer do not block each other, and a crash cannot leave half a write.
    cursor.execute("PRAGMA journal_mode=WAL")
    # A saved trade is on the disk before the app says it is saved.
    cursor.execute("PRAGMA synchronous=FULL")
    # Wait for another writer instead of failing at once.
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


if engine.dialect.name == "sqlite" and not DEMO_FILE:
    event.listen(engine.sync_engine, "connect", set_sqlite_pragmas)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency for obtaining an async database session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
