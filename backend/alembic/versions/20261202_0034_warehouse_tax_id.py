"""Record the CNPJ of a warehouse.

Revision ID: 20261202_0034
Revises: 20261202_0033

Warehouses are usually third-party establishments identified by their CNPJ,
which also lets the form fill name and address from the public lookup.
Optional, stored without mask; existing rows stay empty.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261202_0034"
down_revision = "20261202_0033"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "warehouses",
        sa.Column("tax_id", sa.String(20), nullable=False, server_default=""),
    )


def downgrade() -> None:
    op.drop_column("warehouses", "tax_id")
