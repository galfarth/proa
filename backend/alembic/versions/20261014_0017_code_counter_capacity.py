"""Reserve numeric legacy suffixes and widen commercial counters safely.

Revision ID: 20261014_0017
Revises: 20261013_0016
"""
from alembic import op
import sqlalchemy as sa

revision = "20261014_0017"
down_revision = "20261013_0016"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("commercial_sequences", "value", existing_type=sa.Integer(), type_=sa.BigInteger(), existing_nullable=False)
    for table, prefix, column in [
        ("demands", "DEM", "code"), ("bids", "BID", "code"),
        ("proposals", "PROP", "code"), ("issues", "PEN", "code"),
        ("audits", "AUD", "code"), ("contracts", "CTR", "contract_number"),
    ]:
        # Legacy UUID fragments may contain only digits and have 8 or 12 chars.
        # Reserve those ranges once; runtime allocation remains atomic UPSERT.
        op.execute(sa.text(f"""INSERT INTO commercial_sequences(prefix, year, value)
            SELECT '{prefix}', split_part({column}, '-', 2)::int,
                   MAX(split_part({column}, '-', 3)::bigint)
            FROM {table} WHERE {column} ~ '^{prefix}-[0-9]{{4}}-[0-9]+$'
            GROUP BY split_part({column}, '-', 2)::int
            ON CONFLICT (prefix,year) DO UPDATE SET value =
              GREATEST(commercial_sequences.value, EXCLUDED.value)"""))


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM commercial_sequences WHERE value > 2147483647")):
        raise RuntimeError("Counter exceeds integer capacity; downgrade would lose numbering history.")
    op.alter_column("commercial_sequences", "value", existing_type=sa.BigInteger(), type_=sa.Integer(), existing_nullable=False)
