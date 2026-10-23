"""Scope warehouse operators to the owning company.

Revision ID: 20261023_0026
Revises: 20261023_0025
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261023_0026"
down_revision: str | Sequence[str] | None = "20261023_0025"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint(
        "warehouses_operator_partner_id_fkey", "warehouses", type_="foreignkey"
    )
    op.create_foreign_key(
        "fk_warehouse_operator_company",
        "warehouses",
        "business_partners",
        ["operator_partner_id", "company_id"],
        ["id", "company_id"],
        ondelete="RESTRICT",
    )


def downgrade():
    op.drop_constraint(
        "fk_warehouse_operator_company", "warehouses", type_="foreignkey"
    )
    op.create_foreign_key(
        "warehouses_operator_partner_id_fkey",
        "warehouses",
        "business_partners",
        ["operator_partner_id"],
        ["id"],
    )
