"""Preserve selection contracts and support explicit shipper-recorded hiring.

Revision ID: 20261031_0031
Revises: 20261028_0030
"""

import sqlalchemy as sa
from alembic import op

revision = "20261031_0031"
down_revision = "20261028_0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "contracts",
        sa.Column(
            "contracting_method",
            sa.String(12),
            nullable=False,
            server_default="SELECTION",
        ),
    )
    op.alter_column("contracts", "proposal_id", existing_type=sa.Uuid(), nullable=True)
    op.alter_column(
        "contracts", "bid_selection_id", existing_type=sa.Uuid(), nullable=True
    )
    op.create_check_constraint(
        "ck_contract_source",
        "contracts",
        "(contracting_method = 'SELECTION' AND proposal_id IS NOT NULL "
        "AND bid_selection_id IS NOT NULL) OR "
        "(contracting_method = 'DIRECT' AND proposal_id IS NULL "
        "AND bid_selection_id IS NULL)",
    )


def downgrade() -> None:
    # Never delete direct contracts to fit the previous schema.
    connection = op.get_bind()
    if connection.scalar(
        sa.text("SELECT count(*) FROM contracts WHERE contracting_method = 'DIRECT'")
    ):
        raise RuntimeError(
            "Contratos diretos existentes: downgrade bloqueado para preservar os dados."
        )
    op.drop_constraint("ck_contract_source", "contracts", type_="check")
    op.alter_column("contracts", "proposal_id", existing_type=sa.Uuid(), nullable=False)
    op.alter_column(
        "contracts", "bid_selection_id", existing_type=sa.Uuid(), nullable=False
    )
    op.drop_column("contracts", "contracting_method")
