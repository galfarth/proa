# ruff: noqa: F811
from datetime import date, timedelta
from uuid import UUID, uuid4

import pytest
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401

from app.models.fleet import FleetCapability, VehicleImplement
from app.models.quotation import Demand


@pytest.fixture
def scenario(world):
    demand, bid = setup_bid(world)
    body = proposal_payload(world)
    with Session(world["engine"]) as db:
        implement = VehicleImplement(code="GRANELEIRO", name="Graneleiro")
        db.add(implement)
        db.flush()
        d = db.get(Demand, UUID(demand["id"]))
        d.required_implement_id = implement.id
        d.minimum_vehicle_capacity_t = 30
        d.maximum_axle_count = 9
        cap = FleetCapability(
            company_id=UUID(world["carrier"]["company_id"]),
            vehicle_type_id=UUID(world["vehicle_type_id"]),
            implement_id=implement.id,
            ownership="OWN",
            capacity_t=32,
            axle_count=6,
            restrictions="",
            is_active=True,
            available_from=date.fromisoformat(body["loading_availability"]),
            created_by=world["carrier"]["profile_id"],
        )
        db.add(cap)
        db.commit()
        body["fleet_capability_id"] = str(cap.id)
    return bid, body


def test_compatible_proposal_snapshot_and_authorization(world, scenario):
    c = world["client"]
    bid, body = scenario
    headers = world["carrier"]["headers"]
    path = f"/api/v1/opportunities/{bid['id']}"
    assert (
        c.post(
            path + "/compatibility", json=body, headers=world["shipper"]["headers"]
        ).status_code
        == 403
    )
    assert (
        c.post(
            path + "/compatibility",
            json=body,
            headers=world["other_carrier"]["headers"],
        ).status_code
        == 404
    )
    response = c.post(path + "/compatibility", json=body, headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "COMPATIBLE"
    result = c.post(path + "/proposals", json=body, headers=headers)
    assert result.status_code == 201, result.text
    snapshot = result.json()["compatibility_snapshot"]
    with Session(world["engine"]) as db:
        db.get(FleetCapability, UUID(body["fleet_capability_id"])).capacity_t = 20
        db.commit()
    stored = c.get("/api/v1/me/proposals", headers=headers).json()["items"][0]
    assert stored["compatibility_snapshot"] == snapshot
    assert "96" not in [
        x["expected"] for x in snapshot["checks"] if x["code"] == "VEHICLE_CAPACITY"
    ]


@pytest.mark.parametrize(
    "field,value",
    [
        ("capacity_t", 20),
        ("axle_count", 10),
        ("is_active", False),
        ("implement_id", None),
        ("restrictions", "Acesso exige agendamento"),
    ],
)
def test_constraints_partial_or_incompatible(world, scenario, field, value):
    c = world["client"]
    bid, body = scenario
    headers = world["carrier"]["headers"]
    with Session(world["engine"]) as db:
        setattr(
            db.get(FleetCapability, UUID(body["fleet_capability_id"])), field, value
        )
        db.commit()
    path = f"/api/v1/opportunities/{bid['id']}"
    partial = field in ["implement_id", "restrictions"]
    result = c.post(path + "/compatibility", json=body, headers=headers)
    assert result.json()["status"] == ("PARTIAL" if partial else "INCOMPATIBLE")
    assert c.post(path + "/proposals", json=body, headers=headers).status_code == 422
    body["compatibility_acknowledged"] = True
    assert c.post(path + "/proposals", json=body, headers=headers).status_code == (
        201 if partial else 422
    )


def test_availability_and_foreign_capability(world, scenario):
    c = world["client"]
    bid, body = scenario
    headers = world["carrier"]["headers"]
    path = f"/api/v1/opportunities/{bid['id']}"
    with Session(world["engine"]) as db:
        cap = db.get(FleetCapability, UUID(body["fleet_capability_id"]))
        cap.available_from = date.fromisoformat(
            body["loading_availability"]
        ) + timedelta(days=1)
        db.commit()
    assert (
        c.post(path + "/compatibility", json=body, headers=headers).json()["status"]
        == "INCOMPATIBLE"
    )
    assert c.post(path + "/proposals", json=body, headers=headers).status_code == 422
    body["fleet_capability_id"] = str(uuid4())
    assert (
        c.post(path + "/compatibility", json=body, headers=headers).status_code == 404
    )


def test_legacy_implausible_capacities_are_not_compared(world, scenario):
    """Stored 0.001 t (legacy data) must not be read as a real requirement."""
    c = world["client"]
    bid, body = scenario
    headers = world["carrier"]["headers"]
    with Session(world["engine"]) as db:
        db.get(FleetCapability, UUID(body["fleet_capability_id"])).capacity_t = 0.001
        db.commit()
    path = f"/api/v1/opportunities/{bid['id']}/compatibility"
    checks = c.post(path, json=body, headers=headers).json()["checks"]
    capacity = next(x for x in checks if x["code"] == "VEHICLE_CAPACITY")
    assert capacity["status"] == "UNKNOWN"
    assert capacity["actual"] is None
