"""Create persistent agent task and execution history tables.

Revision ID: 0001_agent_tasks
Revises:
Create Date: 2026-12-14
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0001_agent_tasks"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "agent_tasks",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("principal_id", sa.String(length=128), nullable=False),
        sa.Column("workspace_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("context", sa.Text(), nullable=False),
        sa.Column("cancel_requested", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_agent_tasks_principal_updated", "agent_tasks", ["principal_id", "updated_at"]
    )
    op.create_index(
        "ix_agent_tasks_workspace_updated", "agent_tasks", ["workspace_id", "updated_at"]
    )
    op.create_table(
        "agent_task_messages",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "task_id",
            sa.String(length=36),
            sa.ForeignKey("agent_tasks.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("provider_id", sa.String(length=64)),
        sa.Column("model_id", sa.String(length=256)),
        sa.Column("attempt_id", sa.String(length=36)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("task_id", "sequence", name="uq_agent_task_message_sequence"),
    )
    op.create_index("ix_agent_task_messages_task_id", "agent_task_messages", ["task_id"])
    op.create_table(
        "agent_provider_attempts",
        sa.Column("request_id", sa.String(length=36), primary_key=True),
        sa.Column(
            "task_id",
            sa.String(length=36),
            sa.ForeignKey("agent_tasks.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_message_id",
            sa.String(length=36),
            sa.ForeignKey("agent_task_messages.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider_id", sa.String(length=64), nullable=False),
        sa.Column("model_id", sa.String(length=256), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("retry_of_request_id", sa.String(length=36)),
        sa.Column("error_code", sa.String(length=64)),
        sa.Column("error_message", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_agent_attempts_task_created", "agent_provider_attempts", ["task_id", "created_at"]
    )
    op.create_table(
        "agent_task_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "task_id",
            sa.String(length=36),
            sa.ForeignKey("agent_tasks.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", sa.String(length=64), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_agent_task_events_task_id", "agent_task_events", ["task_id", "id"])


def downgrade() -> None:
    op.drop_index("ix_agent_task_events_task_id", table_name="agent_task_events")
    op.drop_table("agent_task_events")
    op.drop_index("ix_agent_attempts_task_created", table_name="agent_provider_attempts")
    op.drop_table("agent_provider_attempts")
    op.drop_index("ix_agent_task_messages_task_id", table_name="agent_task_messages")
    op.drop_table("agent_task_messages")
    op.drop_index("ix_agent_tasks_workspace_updated", table_name="agent_tasks")
    op.drop_index("ix_agent_tasks_principal_updated", table_name="agent_tasks")
    op.drop_table("agent_tasks")
