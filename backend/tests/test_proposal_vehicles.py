# ruff: noqa: F811
"""Vehicles offered in a proposal and the ANTT floor shown next to its price."""

from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_intelligence import MANIFEST, import_release
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401

from app.models.master_data import Location, VehicleType
from app.models.quotation import Demand


def add_vehicle(world, name="Carreta LS 6 eixos", axles=6, category="COMBINATION"):
    with Session(world["engine"]) as db:
        vehicle = VehicleType(
            code=f"VTP-{axles}", name=name, category=category, axle_count=axles
        )
        db.add(vehicle)
        db.commit()
        return str(vehicle.id)


def test_proposal_offers_more_than_one_vehicle(world):
    _, bid = setup_bid(world)
    url = f"/api/v1/opportunities/{bid['id']}/proposals"
    headers = world["carrier"]["headers"]
    body = proposal_payload(world)
    unknown = {**body, "other_vehicle_type_ids": [str(uuid4())]}
    assert world["client"].post(url, headers=headers, json=unknown).status_code == 422
    body["other_vehicle_type_ids"] = [add_vehicle(world)]
    result = world["client"].post(url, headers=headers, json=body)
    assert result.status_code == 201, result.text
    assert result.json()["vehicle_type"] == "Carreta + Carreta LS 6 eixos"
    assert result.json()["vehicle_type_id"] == world["vehicle_type_id"]


def test_every_offered_vehicle_must_match_the_required_one(world):
    demand, bid = setup_bid(world)
    with Session(world["engine"]) as db:
        row = db.get(Demand, UUID(demand["id"]))
        row.vehicle_type_id = UUID(world["vehicle_type_id"])
        db.commit()
    body = {
        **proposal_payload(world),
        "other_vehicle_type_ids": [add_vehicle(world)],
    }
    assessment = world["client"].post(
        f"/api/v1/opportunities/{bid['id']}/compatibility",
        headers=world["carrier"]["headers"],
        json=body,
    )
    assert assessment.json()["status"] == "INCOMPATIBLE"


def test_carrier_sees_where_to_load_and_unload_without_contacts(world):
    demand, bid = setup_bid(world)
    with Session(world["engine"]) as db:
        place = db.get(Location, UUID(demand["origin_location_id"]))
        place.city, place.state = "Rio Verde", "GO"
        place.street, place.number, place.district = "Rua A", "950", "Sol"
        place.complement, place.postal_code = "", "75900000"
        place.contact_name, place.contact_phone = "Private contact", "47900000000"
        db.commit()
    answer = world["client"].get(
        f"/api/v1/opportunities/{bid['id']}", headers=world["carrier"]["headers"]
    )
    place = answer.json()["demand"]["catalog_references"]["origin_location_id"]
    assert place["city"] == "Rio Verde/GO"
    assert place["address"] == "Rua A, 950 • Sol • CEP 75900000"
    assert "Private contact" not in answer.text and "47900000000" not in answer.text


def test_carrier_sees_the_floor_of_its_own_opportunity(world):
    with Session(world["engine"]) as db:
        import_release(db, MANIFEST)
        db.commit()
    vehicle = add_vehicle(world)
    demand, bid = setup_bid(world)

    def set_distance(value):
        with Session(world["engine"]) as db:
            db.get(Demand, UUID(demand["id"])).distance_km = value
            db.commit()

    set_distance(None)

    def reference(actor="carrier", **params):
        return world["client"].get(
            f"/api/v1/opportunities/{bid['id']}/antt-reference",
            headers=world[actor]["headers"],
            params={"vehicle_type_id": vehicle, **params},
        )

    answer = reference()
    assert answer.status_code == 200, answer.text
    missing = answer.json()
    assert missing["reference"] is None and "Granel sólido" in missing["cargo_types"]
    informed = {"cargo_type": "Granel sólido"}
    # Without the shipper's distance, the carrier simulates with its own.
    simulated = reference(**informed, distance_km="840").json()
    assert simulated["distance_km"] is None
    assert simulated["reference"]["per_vehicle"] == "7033.85"
    assert reference(**informed).json()["reference"] is None
    set_distance(840)
    # The shipper's distance always wins.
    floor = reference(**informed, distance_km="10").json()["reference"]
    # 96 t in a 6-axle combination (32 t) are 3 vehicles.
    assert (floor["per_vehicle"], floor["vehicles"]) == ("7033.85", 3)
    # A plausible fleet capacity (6 axles: up to 39 t) is used as informed.
    fleet = reference(**informed, capacity_t="39").json()["reference"]
    assert (fleet["payload_source"], fleet["payload_t"]) == ("FLEET", "39")
    # An implausible one falls back to the typical 32 t.
    wrong = reference(**informed, capacity_t="48").json()["reference"]
    assert (wrong["payload_source"], wrong["vehicles"]) == ("TYPICAL_FALLBACK", 3)
    assert reference("shipper", **informed).status_code == 403

    # A tractor's own axles are not the combination's, so it has no floor.
    tractor = add_vehicle(world, "Cavalo mecânico 6x2", 3, "TRACTOR")
    refused = reference(**informed, vehicle_type_id=tractor)
    assert refused.status_code == 422 and "conjunto" in refused.json()["detail"]
    with Session(world["engine"]) as db:
        db.get(Demand, UUID(demand["id"])).vehicle_type_id = UUID(tractor)
        db.commit()
    stated = world["client"].get(
        f"/api/v1/opportunities/{bid['id']}/antt-reference",
        headers=world["carrier"]["headers"],
        params=informed,
    )
    assert stated.status_code == 200 and stated.json()["reference"] is None
