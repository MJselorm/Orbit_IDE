"""Persist agent actions, authorization decisions, and per-turn context.

Revision ID: 0002_agent_actions
Revises: 0001_agent_tasks
Create Date: 2026-12-15
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0002_agent_actions"
down_revision = "0001_agent_tasks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "agent_task_messages",
        sa.Column("workflow", sa.String(length=32), nullable=False, server_default="explore"),
    )
    op.add_column(
        "agent_task_messages",
        sa.Column("context", sa.Text(), nullable=False, server_default=""),
    )
    op.create_table(
        "agent_task_actions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "task_id",
            sa.String(length=36),
            sa.ForeignKey("agent_tasks.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "message_id",
            sa.String(length=36),
            sa.ForeignKey("agent_task_messages.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("result", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_agent_task_actions_task_created",
        "agent_task_actions",
        ["task_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_agent_task_actions_task_created", table_name="agent_task_actions")
    op.drop_table("agent_task_actions")
    op.drop_column("agent_task_messages", "context")
    op.drop_column("agent_task_messages", "workflow")
