"""Generate internal catalog and branch codes atomically.

Revision ID: 602f9ebde364
Revises: 20261017_0021
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "602f9ebde364"
down_revision: str | Sequence[str] | None = "20261017_0021"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CATALOGS = [
    ("locations", "LOC", True),
    ("products", "PRD", True),
    ("packagings", "EMB", True),
    ("routes", "ROT", True),
    ("units", "UNI", False),
    ("vehicle_types", "VTP", False),
    ("vehicle_implements", "IMP", False),
]


def upgrade() -> None:
    op.create_table(
        "catalog_code_sequences",
        sa.Column("prefix", sa.String(length=8), nullable=False),
        sa.Column("scope_key", sa.String(length=40), nullable=False),
        sa.Column("value", sa.BigInteger(), nullable=False),
        sa.PrimaryKeyConstraint(
            "prefix", "scope_key", name="pk_catalog_code_sequences"
        ),
    )

    # Branches had no PROA code. Give existing rows stable values in their
    # company scope; IDs, memberships and operational references stay intact.
    op.add_column("branches", sa.Column("code", sa.String(length=40), nullable=True))
    op.execute(
        """WITH numbered AS (
               SELECT id, company_id,
                      row_number() OVER (
                          PARTITION BY company_id ORDER BY created_at, id
                      ) AS n
               FROM branches
           )
           UPDATE branches b
           SET code = 'FIL-' || lpad(n.n::text, 6, '0')
           FROM numbered n WHERE b.id = n.id"""
    )
    op.alter_column(
        "branches", "code", existing_type=sa.String(length=40), nullable=False
    )
    op.create_unique_constraint(
        "uq_branches_company_code", "branches", ["company_id", "code"]
    )
    op.execute(
        """INSERT INTO catalog_code_sequences(prefix, scope_key, value)
           SELECT 'FIL', company_id::text, MAX(split_part(code, '-', 2)::bigint)
           FROM branches WHERE code ~ '^FIL-[0-9]{6}$'
           GROUP BY company_id
           ON CONFLICT (prefix, scope_key) DO UPDATE SET value =
             GREATEST(catalog_code_sequences.value, EXCLUDED.value)"""
    )

    # Preserve all existing values and reserve only existing codes matching
    # the newly introduced generated format.
    for table, prefix, private in CATALOGS:
        scope = "company_id::text" if private else "'GLOBAL'"
        group_by = f"GROUP BY {scope}" if private else ""
        op.execute(
            sa.text(
                f"""INSERT INTO catalog_code_sequences(prefix, scope_key, value)
                    SELECT :prefix, {scope},
                           COALESCE(MAX(split_part(code, '-', 2)::bigint), 0)
                    FROM {table}
                    WHERE code ~ :pattern
                    {group_by}
                    ON CONFLICT (prefix, scope_key) DO UPDATE SET value =
                      GREATEST(catalog_code_sequences.value, EXCLUDED.value)"""
            ).bindparams(prefix=prefix, pattern=f"^{prefix}-[0-9]{{6}}$")
        )

    op.execute("ALTER TABLE catalog_code_sequences ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE catalog_code_sequences FROM anon, authenticated")

    # Installed by migration 20261013_0016; these triggers keep codes immutable
    # even for updates that bypass the API.
    for table in ["branches", *(table for table, _, _ in CATALOGS)]:
        op.execute(
            f"CREATE TRIGGER immutable_{table}_code BEFORE UPDATE OF code ON {table} "
            "FOR EACH ROW EXECUTE FUNCTION proa_immutable_commercial_code('code')"
        )


def downgrade() -> None:
    issued = op.get_bind().scalar(
        sa.text(
            "SELECT (SELECT count(*) FROM catalog_code_sequences) + "
            "(SELECT count(*) FROM branches WHERE code IS NOT NULL)"
        )
    )
    if issued:
        raise RuntimeError(
            "Downgrade blocked: preserve issued catalog/branch codes "
            "and counter history."
        )
    for table in ["branches", *(table for table, _, _ in CATALOGS)]:
        op.execute(f"DROP TRIGGER immutable_{table}_code ON {table}")
    op.drop_constraint("uq_branches_company_code", "branches", type_="unique")
    op.drop_column("branches", "code")
    op.drop_table("catalog_code_sequences")
