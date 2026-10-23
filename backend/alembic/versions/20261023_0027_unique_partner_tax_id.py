"""Prevent duplicate confirmed partner tax identifiers per company.

Revision ID: 20261023_0027
Revises: 20261023_0026
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261023_0027"
down_revision: str | Sequence[str] | None = "20261023_0026"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index(
        "uq_business_partner_tax_id",
        "business_partners",
        ["company_id", "tax_id"],
        unique=True,
        postgresql_where=sa.text("tax_id IS NOT NULL AND length(tax_id) > 0"),
    )


def downgrade():
    op.drop_index("uq_business_partner_tax_id", table_name="business_partners")
