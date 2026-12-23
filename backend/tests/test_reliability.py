import sqlite3
from contextlib import closing

import pytest
from sqlalchemy import event, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.backup import back_up, sqlite_file
from app.core.database import get_db, set_sqlite_pragmas
from app.main import app


def test_sqlite_file_only_for_a_file_on_disk():
    assert str(sqlite_file("sqlite+aiosqlite:////data/journal.db")) == "/data/journal.db"
    assert sqlite_file("sqlite+aiosqlite:///:memory:") is None
    assert sqlite_file("postgresql+asyncpg://localhost/journal") is None


def test_backup_is_complete_daily_and_limited(tmp_path):
    database = tmp_path / "journal.db"
    assert back_up(database, keep=2) is None
    folder = tmp_path / "backups"

    with closing(sqlite3.connect(database)) as live:
        live.execute("PRAGMA journal_mode=WAL")
        live.execute("CREATE TABLE trades (pnl REAL)")
        live.execute("INSERT INTO trades VALUES (12.5)")
        live.commit()
        folder.mkdir()
        for name in ("journal-2020-01-01.db", "journal-2020-01-02.db", "journal-mine.db"):
            (folder / name).touch()

        # The row is still in the write log, where a plain file copy would miss it.
        copy = back_up(database, keep=2)
        assert copy is not None
        with closing(sqlite3.connect(copy)) as saved:
            assert saved.execute("SELECT pnl FROM trades").fetchall() == [(12.5,)]

        assert back_up(database, keep=2) is None
        assert back_up(database, keep=2, force=True) == copy

    # The oldest daily copy goes. A file someone named themselves stays.
    assert {f.name for f in folder.iterdir()} == {
        copy.name,
        "journal-2020-01-02.db",
        "journal-mine.db",
    }


async def test_sqlite_connections_enforce_links_and_survive_crashes(tmp_path):
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'journal.db'}")
    event.listen(engine.sync_engine, "connect", set_sqlite_pragmas)
    async with engine.begin() as connection:
        assert (await connection.execute(text("PRAGMA journal_mode"))).scalar() == "wal"
        await connection.execute(text("CREATE TABLE books (id INTEGER PRIMARY KEY)"))
        await connection.execute(text("CREATE TABLE trades (book INTEGER REFERENCES books(id))"))
    with pytest.raises(IntegrityError):
        async with engine.begin() as connection:
            await connection.execute(text("INSERT INTO trades VALUES (99)"))
    await engine.dispose()


async def test_health_fails_when_the_database_does(client):
    class BrokenSession:
        async def execute(self, _query):
            raise RuntimeError("/secret/path/journal.db is gone")

    working = app.dependency_overrides[get_db]
    app.dependency_overrides[get_db] = lambda: BrokenSession()
    try:
        response = await client.get("/api/v1/health")
    finally:
        app.dependency_overrides[get_db] = working
    assert response.status_code == 503
    assert "secret" not in response.text
