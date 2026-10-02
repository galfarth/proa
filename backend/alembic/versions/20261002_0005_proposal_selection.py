"""Single active bid selection with preserved decision history."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261002_0005"
down_revision = "20260924_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_bid_status", "bids", type_="check")
    op.alter_column("bids", "status", existing_type=sa.String(8), type_=sa.String(12))
    op.create_check_constraint(
        "ck_bid_status",
        "bids",
        "status IN ('DRAFT','OPEN','UNDER_REVIEW','AWARDED','CLOSED','CANCELLED')",
    )
    # Previously CLOSED meant proposals had ended, not a contracted process.
    op.execute("UPDATE bids SET status = 'UNDER_REVIEW' WHERE status = 'CLOSED'")
    op.drop_constraint("ck_proposal_status", "proposals", type_="check")
    op.create_check_constraint(
        "ck_proposal_status",
        "proposals",
        "status IN ('SUBMITTED','SELECTED','NOT_SELECTED','EXPIRED','WITHDRAWN')",
    )
    op.create_unique_constraint("uq_proposal_id_bid", "proposals", ["id", "bid_id"])
    op.create_table(
        "bid_selections",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("bid_id", sa.Uuid(), sa.ForeignKey("bids.id"), nullable=False),
        sa.Column("proposal_id", sa.Uuid(), nullable=False),
        sa.Column(
            "selected_by", sa.Uuid(), sa.ForeignKey("user_profiles.id"), nullable=False
        ),
        sa.Column("selected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("justification", sa.Text(), nullable=False),
        sa.Column("decision_snapshot", postgresql.JSONB(), nullable=False),
        sa.Column("reversed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "reversed_by", sa.Uuid(), sa.ForeignKey("user_profiles.id"), nullable=True
        ),
        sa.Column("reversal_reason", sa.Text(), nullable=True),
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
        sa.ForeignKeyConstraint(
            ["proposal_id", "bid_id"],
            ["proposals.id", "proposals.bid_id"],
            name="fk_selection_proposal_bid",
        ),
        sa.CheckConstraint(
            "length(trim(justification)) > 0", name="ck_selection_justification"
        ),
        sa.CheckConstraint(
            "(reversed_at IS NULL AND reversed_by IS NULL AND reversal_reason IS NULL) "
            "OR (reversed_at IS NOT NULL AND reversed_by IS NOT NULL "
            "AND reversal_reason IS NOT NULL AND length(trim(reversal_reason)) > 0 "
            "AND reversed_at >= selected_at)",
            name="ck_selection_reversal",
        ),
    )
    for column in ["bid_id", "proposal_id", "selected_by", "reversed_by"]:
        op.create_index(f"ix_bid_selections_{column}", "bid_selections", [column])
    op.create_index(
        "uq_bid_selection_active",
        "bid_selections",
        ["bid_id"],
        unique=True,
        postgresql_where=sa.text("reversed_at IS NULL"),
    )
    op.execute("ALTER TABLE public.bid_selections ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE public.bid_selections FROM anon, authenticated")


def downgrade() -> None:
    # Never silently delete decisions or collapse states with business history.
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM bid_selections) OR EXISTS (
            SELECT 1 FROM proposals WHERE status <> 'SUBMITTED'
        ) OR EXISTS (SELECT 1 FROM bids WHERE status IN ('AWARDED','CANCELLED')) THEN
            RAISE EXCEPTION 'Cannot downgrade: selection history or new states exist';
        END IF;
    END $$""")
    op.drop_table("bid_selections")
    op.drop_constraint("uq_proposal_id_bid", "proposals", type_="unique")
    op.drop_constraint("ck_proposal_status", "proposals", type_="check")
    op.create_check_constraint(
        "ck_proposal_status", "proposals", "status = 'SUBMITTED'"
    )
    op.execute("UPDATE bids SET status = 'CLOSED' WHERE status = 'UNDER_REVIEW'")
    op.drop_constraint("ck_bid_status", "bids", type_="check")
    op.alter_column("bids", "status", existing_type=sa.String(12), type_=sa.String(8))
    op.create_check_constraint(
        "ck_bid_status", "bids", "status IN ('DRAFT','OPEN','CLOSED')"
    )
