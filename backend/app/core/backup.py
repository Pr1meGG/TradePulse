"""Dated copies of the local SQLite journal.

Runs with the API, and by hand before anything risky: ``python -m app.core.backup``.
"""

import asyncio
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy.engine import make_url

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("app.backup")

CHECK_INTERVAL_SECONDS = 60 * 60


def sqlite_file(database_url: str) -> Path | None:
    """The database file, or None for another database or one held in memory."""
    url = make_url(database_url)
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        return None
    return Path(url.database)


def back_up(database: Path, keep: int, *, force: bool = False) -> Path | None:
    """Copy the database once a day and drop the oldest daily copies past ``keep``.

    SQLite's own backup is safe while the app is writing, which copying the file is not.
    ``force`` replaces today's copy. Returns the new copy, or None when none was due.
    """
    if not database.is_file():
        return None
    folder = database.parent / "backups"
    folder.mkdir(mode=0o700, exist_ok=True)
    target = folder / f"{database.stem}-{datetime.now(UTC):%Y-%m-%d}.db"
    if target.exists() and not force:
        return None

    partial = target.with_suffix(".partial")
    partial.unlink(missing_ok=True)
    with closing(sqlite3.connect(database)) as source, closing(sqlite3.connect(partial)) as copy:
        source.backup(copy)
        # One plain file is easier to keep and restore than a file with a write log.
        copy.execute("PRAGMA journal_mode=DELETE")
        problem = copy.execute("PRAGMA integrity_check").fetchone()[0]
    if problem != "ok":
        partial.unlink()
        raise RuntimeError(f"The backup failed its integrity check: {problem}")
    partial.chmod(0o600)
    partial.replace(target)

    dated = f"{database.stem}-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].db"
    for old in sorted(folder.glob(dated))[:-keep]:
        old.unlink()
    return target


async def keep_backed_up(database: Path, keep: int) -> None:
    """Check every hour, so an API left running still gets its daily copy."""
    while True:
        try:
            if target := await asyncio.to_thread(back_up, database, keep):
                logger.info(f"Journal backed up to {target}")
        except Exception:
            # The journal still works without a backup, so say so and try again later.
            logger.exception("Journal backup failed")
        await asyncio.sleep(CHECK_INTERVAL_SECONDS)


if __name__ == "__main__":
    settings = get_settings()
    path = sqlite_file(settings.DATABASE_URL)
    made = back_up(path, settings.BACKUP_KEEP, force=True) if path else None
    print(f"Backed up to {made}" if made else "No local database to back up")
