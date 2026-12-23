import csv
import os
from collections.abc import AsyncGenerator
from io import BytesIO
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from openpyxl import Workbook
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
)

from app.core.database import Base, get_db, make_engine, set_sqlite_pragmas
from app.main import app

# In-memory SQLite by default. To run on Postgres, name an EMPTY database: its tables are dropped.
TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "sqlite+aiosqlite:///:memory:")

test_engine = make_engine(TEST_DATABASE_URL)

if test_engine.dialect.name == "sqlite":
    event.listen(test_engine.sync_engine, "connect", set_sqlite_pragmas)

TestAsyncSessionLocal = async_sessionmaker(
    bind=test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"


@pytest.fixture(scope="session")
def synthetic_mt_xlsx() -> bytes:
    """Build the synthetic MT statement from the CSV fixture in memory."""
    csv_path = Path(__file__).with_name("fixtures") / "sanitized_mt_trades.csv"
    text_columns = {"Open Time", "Type", "Item", "Close Time"}
    workbook = Workbook()
    sheet = workbook.active
    assert sheet is not None
    sheet.title = "Closed Trades"

    with csv_path.open(encoding="utf-8", newline="") as source:
        rows = csv.reader(source)
        headers = next(rows)
        sheet.append(headers)
        for row in rows:
            sheet.append(
                [
                    value if column in text_columns else float(value)
                    for column, value in zip(headers, row, strict=True)
                ]
            )

    with BytesIO() as output:
        workbook.save(output)
        return output.getvalue()


@pytest.fixture(autouse=True)
async def setup_test_db():
    """Create fresh schema in in-memory database for each test run."""
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with TestAsyncSessionLocal() as session:
        yield session


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    """Async test client with dependency override for DB session."""

    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as c:
        yield c

    app.dependency_overrides.clear()
