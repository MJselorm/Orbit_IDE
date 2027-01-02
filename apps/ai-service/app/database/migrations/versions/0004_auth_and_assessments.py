"""Add Supabase user and assessment authorization foundation."""
from __future__ import annotations
import sqlalchemy as sa
from alembic import op

revision = "0004_auth_assessments"
down_revision = "0003_attempt_queueing"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.create_table("users", sa.Column("id", sa.String(36), primary_key=True), sa.Column("email", sa.String(320), nullable=False, unique=True), sa.Column("full_name", sa.String(200)), sa.Column("avatar_url", sa.String(2048)), sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()), sa.Column("is_admin", sa.Boolean(), nullable=False, server_default=sa.false()), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
    op.create_index("ix_users_email", "users", ["email"])
    op.create_table("assessments", sa.Column("id", sa.String(36), primary_key=True), sa.Column("title", sa.String(200), nullable=False), sa.Column("description", sa.Text()), sa.Column("host_id", sa.String(36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False), sa.Column("room_code", sa.String(64), nullable=False), sa.Column("status", sa.String(32), nullable=False, server_default="draft"), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()), sa.UniqueConstraint("room_code", name="uq_assessments_room_code"))
    op.create_index("ix_assessments_host_status", "assessments", ["host_id", "status"])
    op.create_table("assessment_participants", sa.Column("id", sa.String(36), primary_key=True), sa.Column("assessment_id", sa.String(36), sa.ForeignKey("assessments.id", ondelete="CASCADE"), nullable=False), sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()), sa.Column("status", sa.String(32), nullable=False, server_default="joined"), sa.UniqueConstraint("assessment_id", "user_id", name="uq_assessment_participant"))
    op.create_index("ix_assessment_participants_user", "assessment_participants", ["user_id"])

def downgrade() -> None:
    op.drop_table("assessment_participants"); op.drop_table("assessments"); op.drop_table("users")
