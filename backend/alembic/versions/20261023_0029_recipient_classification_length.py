"""Allow operational recipient classification value.

Revision ID: 20261023_0029
Revises: 20261023_0028
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261023_0029"
down_revision: str | Sequence[str] | None = "20261023_0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "recipients",
        "classification",
        existing_type=sa.String(10),
        type_=sa.String(20),
        existing_nullable=False,
        existing_server_default="PENDING",
    )


def downgrade() -> None:
    op.alter_column(
        "recipients",
        "classification",
        existing_type=sa.String(20),
        type_=sa.String(10),
        existing_nullable=False,
        existing_server_default="PENDING",
    )
