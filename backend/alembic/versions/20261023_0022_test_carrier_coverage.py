"""Keep simulated coverage separate from carrier declarations."""
from alembic import op
import sqlalchemy as sa

revision = "20261023_0022"
down_revision = "602f9ebde364"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("company_details", sa.Column("test_coverage_states", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("company_details", "test_coverage_states")
