"""Store the route distance informed by the shipper in the demand.

Revision ID: 20261203_0038
Revises: 20261203_0037

The ANTT floor shown to carriers needs the distance. It only existed on
registered routes, so carriers had to type it themselves.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261203_0038"
down_revision = "20261203_0037"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("demands") as table:
        table.add_column(sa.Column("distance_km", sa.Numeric(12, 3), nullable=True))
        table.create_check_constraint(
            "ck_demand_distance", "distance_km IS NULL OR distance_km > 0"
        )


def downgrade() -> None:
    with op.batch_alter_table("demands") as table:
        table.drop_constraint("ck_demand_distance", type_="check")
        table.drop_column("distance_km")
