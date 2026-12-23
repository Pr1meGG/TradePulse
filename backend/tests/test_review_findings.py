"""Ways in, or ways to stop the server, that the second review found."""

import importlib.util
import io
import time
import zipfile
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations
from openpyxl import Workbook

from app.core.config import Settings
from app.core.database import make_engine
from app.ingestion import workbook as limits
from app.ingestion.custom_journal_parser import CustomJournalParser
from app.ingestion.detector import ParserDetector
from tests.test_login import LOGIN, private, sign_in  # noqa: F401


def rewrite(part: str, change) -> bytes:
    """A journal workbook with one of its parts replaced."""
    book = Workbook()
    for value in (
        ["DATE", "DAY", "OUTCOME", "RESULT", "P/L"],
        ["2025-06-05", None, "Buy", "TP", 5],
    ):
        book.active.append(value)
    plain, out = io.BytesIO(), io.BytesIO()
    book.save(plain)
    with zipfile.ZipFile(plain) as old, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as new:
        for name in old.namelist():
            data = old.read(name)
            new.writestr(name, change(data) if name.endswith(part) else data)
    return out.getvalue()


FAR_ROW = b'<row r="99999999999"><c r="A99999999999"><v>1</v></c></row></sheetData>'


@pytest.mark.parametrize(
    ("part", "change"),
    [
        ("sheet1.xml", lambda data: data.replace(b"</sheetData>", FAR_ROW)),
        (
            "sharedStrings.xml",
            lambda data: data.replace(b"</sst>", b"<si/>" * 1_000_000 + b"</sst>"),
        ),
        (
            "styles.xml",
            lambda data: data.replace(b"</cellXfs>", b"<xf/>" * 500_000 + b"</cellXfs>"),
        ),
    ],
)
def test_a_tiny_workbook_cannot_hold_the_server(part, change):
    content = rewrite(part, change)
    start = time.perf_counter()
    try:
        ParserDetector.detect_parser(content, "a.xlsx").parse(content, "a.xlsx", "UTC")
    except limits.FileTooBig:
        pass
    assert time.perf_counter() - start < 5


def test_the_row_limit_covers_every_sheet_together():
    book = Workbook(write_only=True)
    for _ in range(3):
        sheet = book.create_sheet()
        sheet.append(["DATE", "DAY", "OUTCOME", "RESULT", "P/L"])
        for _ in range(4000):
            sheet.append(["2025-06-05", None, "Buy", "TP", 5])
    out = io.BytesIO()
    book.save(out)
    with pytest.raises(limits.FileTooBig):
        CustomJournalParser().parse(out.getvalue(), "a.xlsx", "UTC")


def test_wide_csv_rows_are_cut():
    row = next(limits.RowLimit().rows([["x"] * 5000]))
    assert len(row) == limits.MAX_COLUMNS


async def test_a_sign_in_without_a_length_is_still_limited(private):  # noqa: F811
    sent = 0

    async def endless():
        nonlocal sent
        while sent < 5_000_000:
            sent += 8192
            yield b" " * 8192

    reply = await private.post("/api/v1/auth/login", content=endless())
    assert reply.status_code == 413
    assert (await sign_in(private)).status_code == 200


async def test_malformed_requests_are_not_server_errors(private):  # noqa: F811
    del private.headers["Sec-Fetch-Site"]
    reply = await private.post("/api/v1/auth/login", json=LOGIN, headers={"Origin": "http://["})
    assert reply.status_code == 403
    private.headers["Sec-Fetch-Site"] = "same-origin"
    await sign_in(private)
    reply = await private.get("/api/v1/trades", params={"account_id": "x", "page": 10**19})
    assert reply.status_code == 422


def test_a_hosted_database_never_opens_without_a_login():
    with pytest.raises(ValueError, match="no login"):
        Settings(_env_file=None, DATABASE_URL="postgresql://u:p@db.example/journal")


def test_errors_do_not_carry_what_was_written():
    assert make_engine("sqlite+aiosqlite://").sync_engine.hide_parameters


def test_the_ticket_migration_steps_around_names_in_use():
    path = Path(__file__).parents[1] / "alembic/versions/f2a7d4c81e60_journal_tickets.py"
    spec = importlib.util.spec_from_file_location("tickets", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = sa.create_engine("sqlite://")
    with engine.begin() as db:
        for line in (
            "CREATE TABLE accounts (id, source_timezone)",
            "CREATE TABLE trades (id, account_id, ticket, source, close_time DATETIME,"
            " created_at DATETIME, net_pnl NUMERIC, UNIQUE (account_id, ticket))",
            "CREATE TABLE import_batches (id, status, parser_type)",
            "INSERT INTO accounts VALUES ('a', 'UTC')",
            "INSERT INTO import_batches VALUES ('old', 'PREVIEW', 'Custom Journal Parser'),"
            " ('mt', 'PREVIEW', 'MT4/MT5 CSV Parser')",
        ):
            db.execute(sa.text(line))
        for number, ticket in enumerate(["JRNL_CSV_0002", "JRNL_20260105_1000_1", "JRNL_CSV_0003"]):
            db.execute(
                sa.text(
                    "INSERT INTO trades VALUES (:id, 'a', :ticket, 'IMPORT',"
                    " '2026-01-05 10:00:00.000000', '2026-01-06 10:00:00.000000', 10)"
                ),
                {"id": str(number), "ticket": ticket},
            )
        with Operations.context(MigrationContext.configure(db)):
            migration.upgrade()
        tickets = db.execute(sa.text("SELECT ticket FROM trades ORDER BY id")).scalars().all()
        assert tickets == [f"JRNL_20260105_1000_{n}" for n in (2, 1, 3)]
        states = db.execute(sa.text("SELECT id, status FROM import_batches ORDER BY id")).all()
        assert [tuple(row) for row in states] == [("mt", "PREVIEW"), ("old", "FAILED")]
