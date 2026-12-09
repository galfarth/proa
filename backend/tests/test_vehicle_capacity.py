# ruff: noqa: F811
"""A stated capacity per vehicle must be plausible for the vehicle type.

Regression: 96 t, Rodotrem 9 eixos, 1.000 km and 0,001 t per vehicle produced
96.000 vehicles and an ANTT floor of R$ 990.213.120,00.
"""

from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID

import pytest
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_contracts import make_contract
from test_quotation import demand_payload, world  # noqa: F401

from app.domain.antt.importing import import_release
from app.domain.antt.schemas import DemandFloorReference
from app.domain.vehicle_payload import (
    MAX_VEHICLES,
    is_plausible_payload,
    plausible_payload_range,
)
from app.models.contract import Contract
from app.models.master_data import VehicleType
from app.models.quotation import Demand
from app.services.antt import demand_reference

MANIFEST = Path(__file__).parents[1] / "app/domain/antt/coefficients/2026-09-30.json"
RANGE_MESSAGE = "Capacidade por veículo fora do esperado para Rodotrem 9 eixos"


@pytest.fixture
def rodotrem(world):
    with Session(world["engine"]) as db:
        import_release(db, MANIFEST)
        vehicle = VehicleType(
            code="RODOTREM-9",
            name="Rodotrem 9 eixos",
            category="COMBINATION",
            axle_count=9,
        )
        db.add(vehicle)
        db.commit()
        return str(vehicle.id)


def floor_body(vehicle_id, **changes):
    return {
        "operation_date": "2026-10-08",
        "cargo_type": "Carga Geral",
        "vehicle_type_id": vehicle_id,
        "distance_km": "1000",
        "volume_t": "96",
    } | changes


def test_plausible_range_follows_the_typical_payload():
    rodotrem = SimpleNamespace(category="COMBINATION", axle_count=9)
    assert plausible_payload_range(rodotrem) == (Decimal(12), Decimal(58))
    assert plausible_payload_range(SimpleNamespace(category="LIGHT", axle_count=2)) == (
        Decimal(1),
        Decimal(4),
    )
    # Unknown typical payload: any road vehicle.
    assert plausible_payload_range(None) == (Decimal(1), Decimal(60))
    assert not is_plausible_payload(rodotrem, Decimal("0.001"))
    assert is_plausible_payload(rodotrem, Decimal(50))
    assert not is_plausible_payload(rodotrem, Decimal(59))


def field_error(response, field):
    """The message the API attaches to ``field`` (Pydantic-style detail)."""
    assert response.status_code == 422, response.text
    [item] = response.json()["detail"]
    assert item["loc"] == ["body", field]
    return item["msg"].removeprefix("Value error, ")


def test_demand_rejects_implausible_capacity(world, rodotrem):
    c, h = world["client"], world["shipper"]["headers"]
    body = demand_payload(world) | {"vehicle_type_id": rodotrem}
    rejected = c.post(
        "/api/v1/demands",
        headers=h,
        json=body | {"minimum_vehicle_capacity_t": "0.001"},
    )
    message = field_error(rejected, "minimum_vehicle_capacity_t")
    assert message == f"{RANGE_MESSAGE} (entre 12 e 58 t)."
    created = c.post(
        "/api/v1/demands", headers=h, json=body | {"minimum_vehicle_capacity_t": "50"}
    )
    assert created.status_code == 201, created.text
    # Changing the vehicle cannot leave the stated capacity implausible.
    with Session(world["engine"]) as db:
        small = VehicleType(code="VUC-2", name="VUC", category="LIGHT", axle_count=2)
        db.add(small)
        db.commit()
        small_id = str(small.id)
    patched = c.patch(
        f"/api/v1/demands/{created.json()['id']}",
        headers=h,
        json={"vehicle_type_id": small_id},
    )
    assert "VUC (entre 1 e 4 t)" in field_error(patched, "minimum_vehicle_capacity_t")


def test_fleet_rejects_implausible_capacity(world, rodotrem):
    c, carrier = world["client"], world["carrier"]
    root = f"/api/v1/companies/{carrier['company_id']}/fleet/capabilities"
    body = {"vehicle_type_id": rodotrem, "ownership": "OWN", "axle_count": 9}
    rejected = c.post(
        root, headers=carrier["headers"], json=body | {"capacity_t": "0.001"}
    )
    assert RANGE_MESSAGE in field_error(rejected, "capacity_t")
    created = c.post(root, headers=carrier["headers"], json=body | {"capacity_t": "50"})
    assert created.status_code == 201, created.text


def test_simulation_rejects_implausible_capacity_and_accepts_valid(world, rodotrem):
    c, h = world["client"], world["shipper"]["headers"]
    url = "/api/v1/intelligence/antt/demand-reference"
    rejected = c.post(
        url, headers=h, json=floor_body(rodotrem, minimum_capacity_t="0.001")
    )
    assert RANGE_MESSAGE in field_error(rejected, "minimum_capacity_t")
    valid = c.post(url, headers=h, json=floor_body(rodotrem, minimum_capacity_t="50"))
    assert valid.status_code == 200, valid.text
    data = valid.json()
    assert (data["payload_source"], data["vehicles"]) == ("DEMAND_MINIMUM", 2)
    assert (data["total"], data["per_ton"]) == ("20629.44", "214.89")


def test_legacy_implausible_capacity_falls_back_to_typical_payload(world, rodotrem):
    with Session(world["engine"]) as db:
        data = demand_reference(
            db,
            DemandFloorReference(
                **floor_body(rodotrem, minimum_capacity_t="0.001"),
            ),
        )
    assert data["per_vehicle"] == "10314.72"
    assert (data["payload_t"], data["payload_source"], data["vehicles"]) == (
        "48",
        "TYPICAL_FALLBACK",
        2,
    )
    assert (data["total"], data["per_ton"]) == ("20629.44", "214.89")
    assert data["warning"] == ""


def test_more_than_the_vehicle_limit_shows_only_the_floor_per_vehicle(world, rodotrem):
    volume = Decimal(48) * (MAX_VEHICLES + 1)
    with Session(world["engine"]) as db:
        data = demand_reference(
            db, DemandFloorReference(**floor_body(rodotrem, volume_t=str(volume)))
        )
    assert data["vehicles"] == MAX_VEHICLES + 1
    assert data["per_vehicle"] == "10314.72"
    assert data["total"] is None and data["per_ton"] is None
    assert "1000 veículos" in data["warning"]


def test_generated_ctes_ignore_legacy_implausible_capacity(world, rodotrem):
    contract, _ = make_contract(world)
    with Session(world["engine"]) as db:
        row = db.get(Contract, UUID(contract["id"]))
        row.vehicle_type_id = UUID(rodotrem)
        db.get(Demand, row.demand_id).minimum_vehicle_capacity_t = Decimal("0.001")
        volume = row.contracted_volume
        db.commit()
    activated = world["client"].post(
        f"/api/v1/contracts/{contract['id']}/activate",
        headers=world["shipper"]["headers"],
    )
    assert activated.status_code == 200, activated.text
    ctes = (
        world["client"]
        .get("/api/v1/ctes", headers=world["shipper"]["headers"])
        .json()["items"]
    )
    # Split by the typical 48 t, never by 0,001 t.
    expected = int(-(-volume // Decimal(48)))
    assert len(ctes) == expected
    if expected > 1:
        detail = (
            world["client"]
            .get(f"/api/v1/ctes/{ctes[0]['id']}", headers=world["shipper"]["headers"])
            .json()
        )
        assert detail["vehicle"]["capacity_t"] == "48"
        assert "fora do esperado" in detail["vehicle"]["capacity_source"]
