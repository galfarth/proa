"""Product packaging compatibility and exact package quantities.

Revision ID: 20261023_0023
Revises: 20261023_0022
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261023_0023"
down_revision: str | Sequence[str] | None = "20261023_0022"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "packagings",
        sa.Column(
            "packaging_kind", sa.String(10), nullable=False, server_default="UNKNOWN"
        ),
    )
    op.add_column("packagings", sa.Column("nominal_weight_kg", sa.Numeric(14, 3)))
    op.add_column("packagings", sa.Column("count_unit_symbol", sa.String(10)))
    op.create_check_constraint(
        "ck_packaging_kind",
        "packagings",
        "packaging_kind IN ('UNITIZED','BULK','UNKNOWN')",
    )
    op.create_check_constraint(
        "ck_packaging_weight",
        "packagings",
        "nominal_weight_kg IS NULL OR nominal_weight_kg > 0",
    )
    op.create_table(
        "product_packagings",
        sa.Column("product_id", sa.Uuid(), nullable=False),
        sa.Column("packaging_id", sa.Uuid(), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(
            ["product_id", "company_id"],
            ["products.id", "products.company_id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["packaging_id", "company_id"],
            ["packagings.id", "packagings.company_id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("product_id", "packaging_id"),
    )
    op.add_column("demands", sa.Column("package_quantity", sa.Numeric(14, 3)))
    op.drop_constraint("ck_demand_unit", "demands", type_="check")
    op.create_check_constraint(
        "ck_demand_unit", "demands", "unit IN ('t','kg','un','sc')"
    )
    op.create_check_constraint(
        "ck_demand_package_quantity",
        "demands",
        "package_quantity IS NULL OR package_quantity >= 0",
    )


def downgrade():
    op.drop_constraint("ck_demand_unit", "demands", type_="check")
    op.create_check_constraint("ck_demand_unit", "demands", "unit IN ('t','kg','un')")
    op.drop_constraint("ck_demand_package_quantity", "demands", type_="check")
    op.drop_column("demands", "package_quantity")
    op.drop_table("product_packagings")
    op.drop_constraint("ck_packaging_weight", "packagings", type_="check")
    op.drop_constraint("ck_packaging_kind", "packagings", type_="check")
    op.drop_column("packagings", "count_unit_symbol")
    op.drop_column("packagings", "nominal_weight_kg")
    op.drop_column("packagings", "packaging_kind")
