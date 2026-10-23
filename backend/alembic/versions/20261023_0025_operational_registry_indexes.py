"""Indexes for scoped operational registry queries.

Revision ID: 20261023_0025
Revises: 20261023_0024
"""
from collections.abc import Sequence

from alembic import op

revision: str = "20261023_0025"
down_revision: str | Sequence[str] | None = "20261023_0024"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index(
        "ix_business_partners_company_id", "business_partners", ["company_id"]
    )
    op.create_index("ix_recipients_company_id", "recipients", ["company_id"])
    op.create_index("ix_recipients_partner_id", "recipients", ["partner_id"])
    op.create_index(
        "ix_partner_addresses_company_id", "partner_addresses", ["company_id"]
    )
    op.create_index(
        "ix_partner_addresses_partner_id", "partner_addresses", ["partner_id"]
    )
    op.create_index(
        "ix_partner_addresses_recipient_id", "partner_addresses", ["recipient_id"]
    )
    op.create_index("ix_warehouses_company_id", "warehouses", ["company_id"])


def downgrade():
    op.drop_index("ix_warehouses_company_id", table_name="warehouses")
    op.drop_index("ix_partner_addresses_recipient_id", table_name="partner_addresses")
    op.drop_index("ix_partner_addresses_partner_id", table_name="partner_addresses")
    op.drop_index("ix_partner_addresses_company_id", table_name="partner_addresses")
    op.drop_index("ix_recipients_partner_id", table_name="recipients")
    op.drop_index("ix_recipients_company_id", table_name="recipients")
    op.drop_index("ix_business_partners_company_id", table_name="business_partners")
