"""Persistent XML import inbox shared by upload and email."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "20261003_0011"
down_revision = "20261003_0010"
branch_labels = depends_on = None


def upgrade():
    op.add_column("ctes", sa.Column("imported_data", sa.JSON(), nullable=True))
    op.create_table(
        "cte_imports",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "carrier_company_id",
            sa.Uuid(),
            sa.ForeignKey("companies.id"),
            nullable=False,
        ),
        sa.Column(
            "carrier_branch_id", sa.Uuid(), sa.ForeignKey("branches.id"), nullable=False
        ),
        sa.Column(
            "created_by", sa.Uuid(), sa.ForeignKey("user_profiles.id"), nullable=False
        ),
        sa.Column("cte_id", sa.Uuid(), sa.ForeignKey("ctes.id")),
        sa.Column("filename", sa.String(240), nullable=False),
        sa.Column("source", sa.String(10), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("error", sa.Text(), nullable=False),
        sa.Column("xml", sa.Text(), nullable=False),
        sa.Column("parsed", JSONB(), nullable=False),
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
        sa.UniqueConstraint(
            "carrier_company_id", "content_hash", name="uq_cte_import_content"
        ),
    )
    for col in ["carrier_company_id", "carrier_branch_id"]:
        op.create_index("ix_cte_imports_" + col, "cte_imports", [col])
    op.execute("ALTER TABLE public.cte_imports ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON public.cte_imports FROM anon, authenticated")
    op.drop_constraint("ck_cte_status", "ctes", type_="check")
    op.create_check_constraint(
        "ck_cte_status", "ctes", "status IN ('REGISTERED','CANCELLED','SUBSTITUTED')"
    )


def downgrade():
    raise RuntimeError("Imported XML history cannot be discarded automatically.")
