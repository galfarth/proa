"""Support volumetric packaging and operational contacts.

Revision ID: 20261023_0028
Revises: 20261023_0027
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261023_0028"
down_revision: str | Sequence[str] | None = "20261023_0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "packagings",
        sa.Column(
            "measurement_dimension",
            sa.String(8),
            nullable=False,
            server_default="MASS",
        ),
    )
    op.add_column("packagings", sa.Column("nominal_capacity", sa.Numeric(14, 3)))
    op.add_column("packagings", sa.Column("capacity_unit_symbol", sa.String(10)))
    op.create_check_constraint(
        "ck_packaging_dimension",
        "packagings",
        "measurement_dimension IN ('MASS','VOLUME','COUNT','OTHER')",
    )
    op.create_check_constraint(
        "ck_packaging_capacity",
        "packagings",
        "nominal_capacity IS NULL OR nominal_capacity > 0",
    )

    op.add_column("products", sa.Column("density_kg_per_l", sa.Numeric(12, 6)))
    op.add_column(
        "products",
        sa.Column(
            "density_status",
            sa.String(10),
            nullable=False,
            server_default="PENDING",
        ),
    )
    op.add_column(
        "products",
        sa.Column("density_source", sa.Text(), nullable=False, server_default=""),
    )
    op.create_check_constraint(
        "ck_product_density_status",
        "products",
        "density_status IN ('PENDING','CONFIRMED')",
    )
    op.create_check_constraint(
        "ck_product_density_value",
        "products",
        "density_kg_per_l IS NULL OR density_kg_per_l > 0",
    )
    op.create_check_constraint(
        "ck_product_confirmed_density",
        "products",
        "density_status <> 'CONFIRMED' OR "
        "(density_kg_per_l IS NOT NULL AND length(trim(density_source)) > 0)",
    )

    op.drop_constraint("ck_recipient_classification", "recipients", type_="check")
    op.create_check_constraint(
        "ck_recipient_classification",
        "recipients",
        "classification IN ('PENDING','DELIVERY','LEGAL','OPERATIONAL')",
    )
    op.drop_constraint("ck_demand_unit", "demands", type_="check")
    op.create_check_constraint(
        "ck_demand_unit", "demands", "unit IN ('t','kg','l','un','sc')"
    )


def downgrade() -> None:
    op.drop_constraint("ck_demand_unit", "demands", type_="check")
    op.create_check_constraint(
        "ck_demand_unit", "demands", "unit IN ('t','kg','un','sc')"
    )
    op.drop_constraint("ck_recipient_classification", "recipients", type_="check")
    op.create_check_constraint(
        "ck_recipient_classification",
        "recipients",
        "classification IN ('PENDING','DELIVERY','LEGAL')",
    )
    op.drop_constraint("ck_product_confirmed_density", "products", type_="check")
    op.drop_constraint("ck_product_density_value", "products", type_="check")
    op.drop_constraint("ck_product_density_status", "products", type_="check")
    op.drop_column("products", "density_source")
    op.drop_column("products", "density_status")
    op.drop_column("products", "density_kg_per_l")
    op.drop_constraint("ck_packaging_capacity", "packagings", type_="check")
    op.drop_constraint("ck_packaging_dimension", "packagings", type_="check")
    op.drop_column("packagings", "capacity_unit_symbol")
    op.drop_column("packagings", "nominal_capacity")
    op.drop_column("packagings", "measurement_dimension")
