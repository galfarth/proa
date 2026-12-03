# ruff: noqa: E501
"""Merge duplicated units of measure.

Revision ID: 20261203_0036
Revises: 20261202_0035

The initial catalog created "Toneladas (t)", "Quilogramas (kg)" and "Unidade
(un)"; a later seed matched units by an upper-case symbol it did not find and
created "Tonelada (TON)", "Quilograma (KG)" and "Unidade (UN)" again. The unit
pickers listed both. For each meaning one unit is kept (the canonical lower-case
symbol, which the conversion code already accepts case-insensitively), every
demand, product and contract reference is moved to it, and the extra rows are
deactivated, not deleted. Demand and contract text snapshots are untouched.
The merge cannot be undone automatically; downgrade only reactivates nothing.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261203_0036"
down_revision = "20261202_0035"
branch_labels = None
depends_on = None

# (dimension, canonical symbol, accepted aliases, display name)
GROUPS = [
    ("MASS", "t", ("t", "ton"), "Tonelada"),
    ("MASS", "kg", ("kg",), "Quilograma"),
    ("COUNT", "un", ("un",), "Unidade"),
]
REFERENCES = [
    ("demands", "unit_id"),
    ("products", "default_unit_id"),
    ("contracts", "unit_id"),
]


def upgrade() -> None:
    db = op.get_bind()
    for dimension, canonical, aliases, name in GROUPS:
        rows = db.execute(
            sa.text(
                "SELECT id, lower(symbol) AS symbol FROM units "
                "WHERE measurement_dimension = :dimension AND is_active "
                "AND lower(symbol) IN :aliases "
                "ORDER BY symbol = :canonical DESC, code"
            ).bindparams(sa.bindparam("aliases", expanding=True)),
            {"dimension": dimension, "aliases": list(aliases), "canonical": canonical},
        ).all()
        if not rows:
            continue
        keep, extras = rows[0].id, [row.id for row in rows[1:]]
        for table, column in REFERENCES:
            for extra in extras:
                db.execute(
                    sa.text(
                        f"UPDATE {table} SET {column} = :keep WHERE {column} = :extra"
                    ),
                    {"keep": keep, "extra": extra},
                )
        for extra in extras:
            db.execute(
                sa.text(
                    "UPDATE units SET is_active = false, updated_at = now() WHERE id = :id"
                ),
                {"id": extra},
            )
        db.execute(
            sa.text(
                "UPDATE units SET name = :name, symbol = :symbol, updated_at = now() WHERE id = :id"
            ),
            {"name": name, "symbol": canonical, "id": keep},
        )


def downgrade() -> None:
    # References were consolidated; splitting them again would be guesswork.
    pass
