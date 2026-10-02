"""Simple bid modalities; existing bids retain sealed total spot behavior."""

import sqlalchemy as sa
from alembic import op

revision = "20261002_0006"
down_revision = "20261002_0005"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "bids",
        sa.Column(
            "quotation_mode", sa.String(8), nullable=False, server_default="SEALED"
        ),
    )
    op.add_column(
        "bids",
        sa.Column(
            "pricing_basis", sa.String(8), nullable=False, server_default="TOTAL"
        ),
    )
    op.add_column(
        "bids",
        sa.Column(
            "procurement_type", sa.String(16), nullable=False, server_default="SPOT"
        ),
    )
    op.create_check_constraint(
        "ck_bid_mode", "bids", "quotation_mode IN ('SEALED','TARGET','RANKING')"
    )
    op.create_check_constraint(
        "ck_bid_pricing", "bids", "pricing_basis IN ('TOTAL','PER_TON','PER_TRIP')"
    )
    op.create_check_constraint(
        "ck_bid_procurement",
        "bids",
        "procurement_type IN ('SPOT','SCHEDULED_VOLUME','PERIOD_CONTRACT')",
    )


def downgrade():
    op.execute(
        """DO $$ BEGIN IF EXISTS (SELECT 1 FROM bids WHERE quotation_mode <> 'SEALED'
        OR pricing_basis <> 'TOTAL' OR procurement_type <> 'SPOT') THEN
        RAISE EXCEPTION 'Cannot discard non-default bid modalities';
        END IF; END $$"""
    )
    for name in ["ck_bid_mode", "ck_bid_pricing", "ck_bid_procurement"]:
        op.drop_constraint(name, "bids", type_="check")
    for name in ["quotation_mode", "pricing_basis", "procurement_type"]:
        op.drop_column("bids", name)
