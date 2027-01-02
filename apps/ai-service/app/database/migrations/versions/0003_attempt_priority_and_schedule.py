"""Persist provider-attempt queue priority and schedule.

Revision ID: 0003_attempt_queueing
Revises: 0002_agent_actions
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0003_attempt_queueing"
down_revision = "0002_agent_actions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "agent_provider_attempts",
        sa.Column("priority", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column("agent_provider_attempts", sa.Column("scheduled_at", sa.DateTime(timezone=True)))
    op.create_index(
        "ix_agent_attempts_pending_schedule", "agent_provider_attempts", ["status", "scheduled_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_agent_attempts_pending_schedule", table_name="agent_provider_attempts")
    op.drop_column("agent_provider_attempts", "scheduled_at")
    op.drop_column("agent_provider_attempts", "priority")
