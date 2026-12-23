"""Set up the login and the online database, from a terminal.

    python -m app.manage login     Set the login for the database in .env
    python -m app.manage online    Set up the hosted database: tables, journal, login

Passwords and database addresses are typed hidden. They are never printed or saved.
"""

import argparse
import asyncio
import getpass
import os
import sys
from decimal import Decimal
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
CHUNK = 500


class Stop(Exception):
    """Something the person at the terminal has to sort out."""


def ask_login() -> tuple[str, str]:
    from app.core.passwords import password_problem

    login_id = input("Login ID: ").strip().lower()
    while True:
        password = getpass.getpass("Password (12 characters or more): ")
        if problem := password_problem(password, login_id):
            print(problem)
        elif getpass.getpass("Same password again: ") != password:
            print("Those two did not match.")
        else:
            return login_id, password


async def set_login(login_id: str, password: str) -> None:
    from app.core.database import AsyncSessionLocal
    from app.services.login_service import LoginService

    async with AsyncSessionLocal() as db:
        await LoginService.set_login(db, login_id, password)


def create_tables() -> None:
    from alembic.config import Config

    from alembic import command

    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    command.upgrade(config, "head")


async def refuse_other_apps() -> None:
    """Stop before touching a database that something else uses."""
    from sqlalchemy import inspect

    from app.core.database import Base, engine

    async with engine.connect() as db:
        found = set(await db.run_sync(lambda sync: inspect(sync).get_table_names()))
    if found - set(Base.metadata.tables) - {"alembic_version"}:
        raise Stop("That database has other tables in it. Use an empty one for TradePulse.")


async def copy_journal(source: Path) -> dict[str, int]:
    """Copy a local SQLite journal into the empty hosted database, all or nothing."""
    from sqlalchemy import create_engine, func, select, text

    from app.core.database import Base, engine
    from app.models import Account, Trade

    if not source.is_file():
        raise Stop(f"There is no journal at {source}.")
    tables = [t for t in Base.metadata.sorted_tables if not t.name.startswith("login")]
    # Read only, so the local journal cannot change.
    local = create_engine(f"sqlite:///file:{source.resolve()}?mode=ro&uri=true")
    counts: dict[str, int] = {}
    try:
        with local.connect() as old:
            async with engine.begin() as new:
                version = text("SELECT version_num FROM alembic_version")
                if old.execute(version).scalar() != (await new.execute(version)).scalar():
                    raise Stop("The local journal needs an update first: alembic upgrade head")
                if (await new.execute(select(func.count()).select_from(Account))).scalar():
                    raise Stop("The hosted database already has a book, so nothing was copied.")
                for table in tables:
                    rows = [dict(row) for row in old.execute(select(table)).mappings()]
                    for start in range(0, len(rows), CHUNK):
                        await new.execute(table.insert(), rows[start : start + CHUNK])
                    copied = (await new.execute(select(func.count()).select_from(table))).scalar()
                    if copied != len(rows):
                        raise Stop(f"{table.name}: {len(rows)} rows here, {copied} there.")
                    counts[table.name] = len(rows)
                values = select(Trade.net_pnl)
                before = sum((Decimal(v) for v in old.execute(values).scalars()), Decimal(0))
                after = sum((Decimal(v) for v in (await new.execute(values)).scalars()), Decimal(0))
                if before != after:
                    raise Stop("The net total changed on the way, so nothing was copied.")
    finally:
        local.dispose()
    return counts


def online(source: Path) -> None:
    os.environ["DATABASE_URL"] = getpass.getpass("Database address (postgresql://...): ").strip()
    os.environ["APP_MODE"] = "private"

    from app.core.config import get_settings

    if not get_settings().is_postgres:
        raise Stop("That is not a Postgres address.")

    asyncio.run(refuse_other_apps())
    print("Creating the tables...")
    create_tables()
    print("Stop TradePulse on this computer first. A trade saved after the copy stays behind.")
    if input(f"Copy the journal from {source}? [y/N] ").strip().lower() == "y":
        counts = asyncio.run(copy_journal(source))
        print(f"Copied {counts['trades']} trades. The counts and the net total match.")
    login_id, password = ask_login()
    asyncio.run(set_login(login_id, password))
    print("Done. The login is set.")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="python -m app.manage", description="Set up the login and the online database."
    )
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("login", help="set the login for the database in .env")
    hosted = commands.add_parser("online", help="set up the hosted database")
    hosted.add_argument("--journal", type=Path, default=BACKEND / "tradepulse.db")
    chosen = parser.parse_args()
    try:
        if chosen.command == "online":
            online(chosen.journal)
        else:
            create_tables()
            asyncio.run(set_login(*ask_login()))
            print("The login is set. Every device is signed out.")
    except Stop as problem:
        sys.exit(str(problem))
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nStopped.")


if __name__ == "__main__":
    main()
