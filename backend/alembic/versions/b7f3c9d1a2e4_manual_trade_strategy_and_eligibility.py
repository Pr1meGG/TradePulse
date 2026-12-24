"""manual_trade_strategy_and_eligibility

Revision ID: b7f3c9d1a2e4
Revises: 5a6a5c7ce8f5
Create Date: 2026-12-21 09:15:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b7f3c9d1a2e4"
down_revision: str | None = "5a6a5c7ce8f5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("trades", schema=None) as batch_op:
        batch_op.add_column(sa.Column("strategy", sa.String(length=100), nullable=True))
        batch_op.add_column(
            sa.Column(
                "is_progress_eligible",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            )
        )
        batch_op.add_column(
            sa.Column(
                "is_demo",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            )
        )
        batch_op.create_index(batch_op.f("ix_trades_strategy"), ["strategy"], unique=False)
        batch_op.create_index(
            batch_op.f("ix_trades_is_progress_eligible"),
            ["is_progress_eligible"],
            unique=False,
        )
        batch_op.create_index(batch_op.f("ix_trades_is_demo"), ["is_demo"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("trades", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_trades_is_demo"))
        batch_op.drop_index(batch_op.f("ix_trades_is_progress_eligible"))
        batch_op.drop_index(batch_op.f("ix_trades_strategy"))
        batch_op.drop_column("is_demo")
        batch_op.drop_column("is_progress_eligible")
        batch_op.drop_column("strategy")
