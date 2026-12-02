"""Renumber legacy catalog codes to the generated PREFIX-000000 format.

Revision ID: 20261202_0032
Revises: 20261031_0031

Revision 602f9ebde364 kept codes typed before automatic numbering ("1", "KG",
"BITREM", test leftovers...). Codes are display identifiers only (no rule reads
them; unit conversion uses the symbol), so legacy ones get the next numbers of
their own sequence, oldest first, and the sequences move past them. IDs and
references are untouched. Historical snapshots keep the code they recorded.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261202_0032"
down_revision = "20261031_0031"
branch_labels = None
depends_on = None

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
    if op.get_bind().dialect.name != "postgresql":
        return
    for table, prefix, private in CATALOGS:
        scope = "company_id::text" if private else "'GLOBAL'"
        scope_x = "x.company_id::text" if private else "'GLOBAL'"
        # PostgreSQL rejects GROUP BY on a constant; global catalogs need none.
        group_by = f"GROUP BY {scope}" if private else ""
        pattern = f"^{prefix}-[0-9]{{6}}$"
        params = dict(prefix=prefix, pattern=pattern)
        op.execute(f"ALTER TABLE {table} DISABLE TRIGGER immutable_{table}_code")
        op.execute(
            sa.text(
                f"""WITH legacy AS (
                        SELECT id, {scope} AS scope,
                               row_number() OVER (
                                   PARTITION BY {scope} ORDER BY created_at, id
                               ) AS n
                        FROM {table} WHERE code !~ :pattern
                    ),
                    base AS (
                        SELECT l.scope, GREATEST(
                            COALESCE((SELECT s.value FROM catalog_code_sequences s
                                      WHERE s.prefix = :prefix
                                        AND s.scope_key = l.scope), 0),
                            COALESCE((SELECT MAX(split_part(x.code, '-', 2)::bigint)
                                      FROM {table} x
                                      WHERE x.code ~ :pattern
                                        AND {scope_x} = l.scope), 0)
                        ) AS value
                        FROM legacy l GROUP BY l.scope
                    )
                    UPDATE {table} r
                    SET code = :prefix || '-' || lpad((b.value + l.n)::text, 6, '0')
                    FROM legacy l JOIN base b ON b.scope = l.scope
                    WHERE r.id = l.id"""
            ).bindparams(**params)
        )
        op.execute(f"ALTER TABLE {table} ENABLE TRIGGER immutable_{table}_code")
        op.execute(
            sa.text(
                f"""INSERT INTO catalog_code_sequences(prefix, scope_key, value)
                    SELECT :prefix, {scope}, MAX(split_part(code, '-', 2)::bigint)
                    FROM {table} WHERE code ~ :pattern {group_by}
                    HAVING count(*) > 0
                    ON CONFLICT (prefix, scope_key) DO UPDATE SET value =
                      GREATEST(catalog_code_sequences.value, EXCLUDED.value)"""
            ).bindparams(**params)
        )


def downgrade() -> None:
    # Issued codes are permanent identifiers: the previous values are not
    # restored, and the standardized codes remain valid for older revisions.
    pass
