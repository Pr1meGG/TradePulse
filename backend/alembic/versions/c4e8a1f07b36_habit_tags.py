"""habit_tags

Revision ID: c4e8a1f07b36
Revises: b7f3c9d1a2e4
Create Date: 2026-12-23 09:00:00.000000

"""
import uuid
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c4e8a1f07b36"
down_revision: str | None = "b7f3c9d1a2e4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

HABIT_COLOR = "#FFB547"

# The single "mistake" choice each trade had before habits.
MISTAKES = {
    "FOMO_CHASING": "FOMO",
    "EARLY_EXIT": "Early exit",
    "MOVED_STOP_LOSS": "Moved SL",
    "OVER_LEVERAGED": "Too large",
    "REVENGE_TRADE": "Revenge trade",
    "EXECUTION_ERROR": "Order error",
    "NEWS_GAMBLING": "News gamble",
}


def upgrade() -> None:
    with op.batch_alter_table("tags", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("kind", sa.String(length=10), server_default="LABEL", nullable=False)
        )
        batch_op.add_column(sa.Column("words", sa.String(length=200), nullable=True))

    # Copy each recorded mistake to a habit. The old column keeps its value.
    db = op.get_bind()
    rows = db.execute(
        sa.text(
            "SELECT t.id, t.account_id, a.mistake_category FROM trade_annotations a "
            "JOIN trades t ON t.id = a.trade_id WHERE a.mistake_category IS NOT NULL"
        )
    ).fetchall()
    for trade_id, account_id, mistake in rows:
        name = MISTAKES.get(mistake, mistake.strip()[:50])
        if not name:
            continue
        tag_id = db.execute(
            sa.text("SELECT id FROM tags WHERE account_id = :account AND name = :name"),
            {"account": account_id, "name": name},
        ).scalar()
        if tag_id is None:
            tag_id = str(uuid.uuid4())
            db.execute(
                sa.text(
                    "INSERT INTO tags (id, account_id, name, color, kind) "
                    "VALUES (:id, :account, :name, :color, 'HABIT')"
                ),
                {"id": tag_id, "account": account_id, "name": name, "color": HABIT_COLOR},
            )
        link = {"trade": trade_id, "tag": tag_id}
        if not db.execute(
            sa.text("SELECT 1 FROM trade_tags WHERE trade_id = :trade AND tag_id = :tag"), link
        ).scalar():
            db.execute(
                sa.text("INSERT INTO trade_tags (trade_id, tag_id) VALUES (:trade, :tag)"), link
            )


def downgrade() -> None:
    with op.batch_alter_table("tags", schema=None) as batch_op:
        batch_op.drop_column("words")
        batch_op.drop_column("kind")
