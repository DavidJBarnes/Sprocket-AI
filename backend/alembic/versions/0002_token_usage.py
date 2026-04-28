"""add token usage and cost to runs

Revision ID: 0002
Revises: 0001
Create Date: 2026-04-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("runs", sa.Column("input_tokens", sa.Integer(), nullable=True))
    op.add_column("runs", sa.Column("output_tokens", sa.Integer(), nullable=True))
    op.add_column("runs", sa.Column("agent_model", sa.String(100), nullable=True))
    op.add_column("runs", sa.Column("cost_usd", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("runs", "cost_usd")
    op.drop_column("runs", "agent_model")
    op.drop_column("runs", "output_tokens")
    op.drop_column("runs", "input_tokens")
