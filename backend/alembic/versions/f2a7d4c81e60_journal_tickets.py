"""journal_tickets

Imported journal rows were numbered by their place in the sheet, so another month's file looked
like the same trades. Rename them by day and amount, as the importer now does.

Revision ID: f2a7d4c81e60
Revises: e91b6c3d5f27
Create Date: 2026-12-23 13:00:00.000000

"""

import re
from collections import Counter
from collections.abc import Sequence
from datetime import UTC
from zoneinfo import ZoneInfo

import sqlalchemy as sa

from alembic import op

revision: str = "f2a7d4c81e60"
down_revision: str | None = "e91b6c3d5f27"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD = re.compile(r"JRNL_(?:CSV_|.{0,4}_\d{4}_)(\d{4,})", re.DOTALL)

accounts = sa.table("accounts", sa.column("id"), sa.column("source_timezone"))
trades = sa.table(
    "trades",
    sa.column("id"),
    sa.column("account_id"),
    sa.column("ticket"),
    sa.column("source"),
    sa.column("close_time", sa.DateTime(timezone=True)),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("net_pnl", sa.Numeric(15, 2)),
)
batches = sa.table("import_batches", sa.column("status"), sa.column("parser_type"))


def _zone(name: str | None):
    try:
        return ZoneInfo(name or "UTC")
    except Exception:
        return UTC


def upgrade() -> None:
    db = op.get_bind()
    zones = {row.id: _zone(row.source_timezone) for row in db.execute(sa.select(accounts))}
    rows = []
    taken = set()
    for row in db.execute(sa.select(trades)):
        taken.add((row.account_id, row.ticket))
        if row.source == "IMPORT" and (found := OLD.fullmatch(row.ticket)):
            rows.append((row.created_at, int(found[1]), row))
    rows.sort(key=lambda item: item[:2])
    seen: Counter = Counter()
    for _, _, row in rows:
        closed = row.close_time if row.close_time.tzinfo else row.close_time.replace(tzinfo=UTC)
        day = closed.astimezone(zones.get(row.account_id, UTC))
        key = f"JRNL_{day:%Y%m%d}_{round(row.net_pnl * 100)}"
        seen[row.account_id, key] += 1
        # The new importer may have used the name already.
        while (row.account_id, f"{key}_{seen[row.account_id, key]}") in taken:
            seen[row.account_id, key] += 1
        db.execute(
            trades.update()
            .where(trades.c.id == row.id)
            .values(ticket=f"{key}_{seen[row.account_id, key]}")
        )

    # A file read before this change still holds the old names. It has to be chosen again.
    db.execute(
        batches.update()
        .where(batches.c.status == "PREVIEW", batches.c.parser_type == "Custom Journal Parser")
        .values(status="FAILED")
    )


def downgrade() -> None:
    """The row numbers are gone, and the new names are as unique, so keep them."""
