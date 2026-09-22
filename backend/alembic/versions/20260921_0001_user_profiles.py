"""Create the API-owned access profiles; no automatic user provisioning.

Revision ID: 20260921_0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "20260921_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_profiles",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("auth_user_id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("display_name", sa.String(160), nullable=False),
        sa.Column("profile_type", sa.String(7), nullable=False),
        sa.Column(
            "is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("auth_user_id", name="uq_user_profiles_auth_user_id"),
        sa.CheckConstraint(
            "profile_type IN ('SHIPPER', 'CARRIER', 'ADMIN')", name="profile_type"
        ),
    )
    # No browser role may read or assign its own access profile.
    op.execute("ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE public.user_profiles FROM anon, authenticated")


def downgrade() -> None:
    op.drop_table("user_profiles")
