# ruff: noqa: E501
"""Classify vehicle types and record their axle count.

Revision ID: 20261202_0035
Revises: 20261202_0034

"Carreta" or "Bitrem" alone did not say how many axles the composition has,
which is what the ANTT floor table and carrier fleets use. Each type now has a
category (light, rigid truck, tractor unit, combination) and the axle count of
the whole vehicle/composition. The standard types are renamed to state their
axles; IDs are kept, so demands and fleets keep their references. Two common
grain compositions missing from the catalog are added.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261202_0035"
down_revision = "20261202_0034"
branch_labels = None
depends_on = None

# current name -> (new name, category, axles, description)
STANDARD = {
    "VUC": ("VUC 2 eixos", "LIGHT", 2, "Veículo urbano de carga."),
    "Utilitário": ("Utilitário 2 eixos", "LIGHT", 2, "Furgão ou picape de carga."),
    "Caminhão 3/4": ("Caminhão 3/4 (2 eixos)", "LIGHT", 2, "Caminhão leve."),
    "Toco": ("Toco 2 eixos", "RIGID", 2, "Caminhão rígido com eixo traseiro simples."),
    "Truck": ("Truck 3 eixos", "RIGID", 3, "Caminhão rígido com dois eixos traseiros."),
    "Bitruck": (
        "Bitruck 4 eixos",
        "RIGID",
        4,
        "Caminhão rígido com dois eixos dianteiros.",
    ),
    "Cavalo mecânico 4x2": (
        "Cavalo mecânico 4x2 (2 eixos)",
        "TRACTOR",
        2,
        "Somente a unidade tratora.",
    ),
    "Cavalo mecânico 6x2": (
        "Cavalo mecânico 6x2 (3 eixos)",
        "TRACTOR",
        3,
        "Somente a unidade tratora.",
    ),
    "Cavalo mecânico 6x4": (
        "Cavalo mecânico 6x4 (3 eixos)",
        "TRACTOR",
        3,
        "Somente a unidade tratora, com tração dupla.",
    ),
    "Carreta": (
        "Carreta 5 eixos",
        "COMBINATION",
        5,
        "Cavalo 4x2 com semirreboque de 3 eixos.",
    ),
    "Bitrem": (
        "Bitrem 7 eixos",
        "COMBINATION",
        7,
        "Cavalo 6x2/6x4 com dois semirreboques.",
    ),
    "Tritrem": (
        "Tritrem 9 eixos",
        "COMBINATION",
        9,
        "Cavalo 6x4 com três semirreboques.",
    ),
    "Rodotrem": (
        "Rodotrem 9 eixos",
        "COMBINATION",
        9,
        "Cavalo 6x4 com dois semirreboques e dolly.",
    ),
}
ADDED = [
    ("Carreta LS 6 eixos", "COMBINATION", 6, "Cavalo 6x2 com semirreboque de 3 eixos."),
    (
        "Bitrem 9 eixos",
        "COMBINATION",
        9,
        "Cavalo 6x4 com dois semirreboques de 3 eixos.",
    ),
]


def upgrade() -> None:
    op.add_column(
        "vehicle_types",
        sa.Column("category", sa.String(20), nullable=False, server_default="RIGID"),
    )
    op.add_column("vehicle_types", sa.Column("axle_count", sa.Integer()))
    op.create_check_constraint(
        "ck_vehicle_type_category",
        "vehicle_types",
        "category IN ('LIGHT','RIGID','TRACTOR','COMBINATION')",
    )
    op.create_check_constraint(
        "ck_vehicle_type_axles",
        "vehicle_types",
        "axle_count IS NULL OR axle_count BETWEEN 2 AND 12",
    )
    if op.get_bind().dialect.name != "postgresql":
        return
    for old, (name, category, axles, description) in STANDARD.items():
        op.execute(
            sa.text(
                """UPDATE vehicle_types
                   SET name = :name, category = :category, axle_count = :axles,
                       description = CASE WHEN description = '' THEN :description
                                          ELSE description END
                   WHERE name = :old
                     AND NOT EXISTS (SELECT 1 FROM vehicle_types WHERE name = :name)"""
            ).bindparams(
                old=old,
                name=name,
                category=category,
                axles=axles,
                description=description,
            )
        )
    for name, category, axles, description in ADDED:
        op.execute(
            sa.text(
                """WITH next AS (
                       INSERT INTO catalog_code_sequences(prefix, scope_key, value)
                       VALUES ('VTP', 'GLOBAL', 1)
                       ON CONFLICT (prefix, scope_key)
                       DO UPDATE SET value = catalog_code_sequences.value + 1
                       RETURNING value
                   )
                   INSERT INTO vehicle_types(code, name, description, category, axle_count)
                   SELECT 'VTP-' || lpad(next.value::text, 6, '0'), :name, :description,
                          :category, :axles
                   FROM next
                   WHERE NOT EXISTS (SELECT 1 FROM vehicle_types WHERE name = :name)"""
            ).bindparams(
                name=name, category=category, axles=axles, description=description
            )
        )


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for old, (name, *_rest) in STANDARD.items():
            op.execute(
                sa.text(
                    "UPDATE vehicle_types SET name = :old WHERE name = :name"
                ).bindparams(old=old, name=name)
            )
    op.drop_constraint("ck_vehicle_type_axles", "vehicle_types")
    op.drop_constraint("ck_vehicle_type_category", "vehicle_types")
    op.drop_column("vehicle_types", "axle_count")
    op.drop_column("vehicle_types", "category")
