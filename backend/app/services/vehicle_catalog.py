"""Vehicle spelling identity, independent from future ANTT configurations."""

import unicodedata

from fastapi import HTTPException
from sqlalchemy import select, text

from app.models.master_data import VehicleType

# Initial controlled vocabulary already seeded by revision 20260924_0004.
INITIAL_VEHICLE_TYPES = {"CARRETA": "Carreta", "TRUCK": "Truck"}


def spelling_key(value: str) -> str:
    return "".join(
        c
        for c in unicodedata.normalize("NFKD", value.casefold())
        if c.isalnum() and not unicodedata.combining(c)
    )


def validate_vehicle_name(db, name: str, record_id=None):
    # Serialize all catalog writers, including inserts into an empty catalog.
    # No new schema or historical renaming is necessary for this small catalog.
    if db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(7240192031)"))
    key = spelling_key(name)
    if not key:
        raise HTTPException(422, "Informe um nome de tipo de veículo válido.")
    for row in db.scalars(select(VehicleType)):
        if row.id != record_id and spelling_key(row.name) == key:
            raise HTTPException(
                409,
                "Tipo de veículo já cadastrado com outra grafia. "
                "Reutilize o cadastro existente.",
            )
