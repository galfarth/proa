from datetime import UTC, date, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401

from app.models.company import Branch, Company, CompanyMembership
from app.models.master_data import (
    Location,
    Packaging,
    Product,
    ProductPackaging,
    Unit,
    VehicleType,
)
from app.models.quotation import Bid, Demand
from app.models.user_profile import ProfileType, UserProfile


@pytest.fixture
def world(app_db, identity):  # noqa: F811
    client, engine = app_db
    with engine.connect() as connection:
        connection.execute(text("PRAGMA foreign_keys=ON"))
    result = {"client": client, "engine": engine}
    with Session(engine) as db:
        for name, role in [
            ("shipper", "SHIPPER"),
            ("other_shipper", "SHIPPER"),
            ("carrier", "CARRIER"),
            ("other_carrier", "CARRIER"),
        ]:
            profile = UserProfile(
                auth_user_id=uuid4(),
                email=name + "@example.test",
                display_name=name,
                profile_type=ProfileType(role),
                is_active=True,
            )
            company = Company(
                company_type=role, legal_name=name, trade_name=name, is_active=True
            )
            db.add_all([profile, company])
            db.flush()
            branch = Branch(
                company_id=company.id,
                name="Matriz",
                city="Joinville",
                state="SC",
                is_active=True,
            )
            db.add(branch)
            db.flush()
            member = CompanyMembership(
                user_profile_id=profile.id,
                company_id=company.id,
                branch_id=branch.id,
                is_active=True,
            )
            db.add(member)
            db.flush()
            result[name] = {
                "headers": {
                    "Authorization": "Bearer " + identity(profile.auth_user_id)
                },
                "company_id": str(company.id),
                "branch_id": str(branch.id),
                "membership_id": str(member.id),
                "profile_id": profile.id,
            }
        unit = Unit(
            code="TON",
            name="Toneladas",
            symbol="t",
            measurement_dimension="MASS",
            decimal_precision=3,
        )
        vehicle = VehicleType(code="CARRETA", name="Carreta", description="")
        db.add_all([unit, vehicle])
        db.flush()
        result["unit_id"] = str(unit.id)
        result["vehicle_type_id"] = str(vehicle.id)
        for name in ["shipper", "other_shipper"]:
            scope = dict(
                company_id=UUID(result[name]["company_id"]),
                created_by=result[name]["profile_id"],
            )
            origin = Location(
                **scope,
                code="ORIGIN",
                name="São Francisco do Sul/SC",
                location_type="PORT",
            )
            destination = Location(
                **scope, code="DEST", name="Campo Verde/MT", location_type="WAREHOUSE"
            )
            packaging = Packaging(**scope, code="BAG", name="Big Bag")
            product = Product(**scope, code="KCL", name="KCL")
            db.add_all([origin, destination, packaging, product])
            db.flush()
            db.add(
                ProductPackaging(
                    product_id=product.id,
                    packaging_id=packaging.id,
                    company_id=scope["company_id"],
                )
            )
            result[name]["catalog_ids"] = {
                "origin_location_id": str(origin.id),
                "destination_location_id": str(destination.id),
                "product_id": str(product.id),
                "packaging_id": str(packaging.id),
                "unit_id": str(unit.id),
            }
        db.commit()
    return result


def demand_payload(world):
    return {
        **world["shipper"]["catalog_ids"],
        "company_id": world["shipper"]["company_id"],
        "branch_id": world["shipper"]["branch_id"],
        "origin": "São Francisco do Sul/SC",
        "destination": "Campo Verde/MT",
        "product": "KCL",
        "packaging": "Big Bag",
        "volume": "96.000",
        "unit": "t",
        "distance_km": "1250.5",
        "loading_date": str(datetime.now(UTC).date() + timedelta(days=10)),
        "loading_end_date": str(datetime.now(UTC).date() + timedelta(days=11)),
        "payment_terms": "30 dias",
        "target_value": "52800.00",
        "commercial_notes": "PRIVATE NEGOTIATION",
        "operational_notes": "PRIVATE INTERNAL",
    }


def setup_bid(world, publish=True):
    c = world["client"]
    h = world["shipper"]["headers"]
    result = c.post("/api/v1/demands", headers=h, json=demand_payload(world))
    assert result.status_code == 201, result.text
    demand = result.json()
    result = c.post(
        f"/api/v1/demands/{demand['id']}/bids",
        headers=h,
        json={
            "deadline": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
            "carrier_company_ids": [world["carrier"]["company_id"]],
        },
    )
    assert result.status_code == 201, result.text
    bid = result.json()
    if publish:
        assert c.post(f"/api/v1/bids/{bid['id']}/publish", headers=h).status_code == 200
    return demand, bid


def proposal_payload(world):
    return {
        "membership_id": world["carrier"]["membership_id"],
        "carrier_branch_id": world["carrier"]["branch_id"],
        "freight_value": "51840.00",
        "available_capacity": "96",
        "vehicle_type_id": world["vehicle_type_id"],
        "validity_date": str(datetime.now(UTC).date() + timedelta(days=5)),
        "loading_availability": str(datetime.now(UTC).date() + timedelta(days=10)),
        "notes": "Teste de cotação",
    }


def test_proposals_close_by_the_first_loading_day(world):
    c, h = world["client"], world["shipper"]["headers"]
    demand = c.post("/api/v1/demands", headers=h, json=demand_payload(world)).json()
    assert demand["distance_km"] == "1250.500"
    first_day = date.fromisoformat(demand["loading_date"])

    def closing(day, hour="22:00"):
        # 22:00 in Brazil is already the next day in UTC.
        return {
            "deadline": f"{day}T{hour}:00-03:00",
            "carrier_company_ids": [world["carrier"]["company_id"]],
        }

    late = closing(first_day + timedelta(days=1), "08:00")
    url = f"/api/v1/demands/{demand['id']}/bids"
    refused = c.post(url, headers=h, json=late)
    assert refused.status_code == 422
    assert f"{first_day:%d/%m/%Y}" in refused.json()["detail"]

    created = c.post(url, headers=h, json=closing(first_day))
    assert created.status_code == 201, created.text
    bid_url = f"/api/v1/bids/{created.json()['id']}"
    assert c.patch(bid_url, headers=h, json=late).status_code == 422

    # Bringing the loading forward also stops the publication.
    earlier = {"loading_date": str(first_day - timedelta(days=1))}
    patched = c.patch(f"/api/v1/demands/{demand['id']}", headers=h, json=earlier)
    assert patched.status_code == 200, patched.text
    assert c.post(f"{bid_url}/publish", headers=h).status_code == 422


def test_full_flow_and_decimal_integrity(world):
    c = world["client"]
    d, b = setup_bid(world)
    sh, ch = world["shipper"]["headers"], world["carrier"]["headers"]
    opportunities = c.get("/api/v1/opportunities", headers=ch)
    assert opportunities.status_code == 200, opportunities.text
    assert opportunities.json()["total"] == 1
    for forbidden in [
        "target_value",
        "commercial_notes",
        "operational_notes",
        "PRIVATE",
    ]:
        assert forbidden not in opportunities.text
    result = c.post(
        f"/api/v1/opportunities/{b['id']}/proposals",
        headers=ch,
        json=proposal_payload(world),
    )
    assert result.status_code == 201, result.text
    assert result.json()["freight_value"] == "51840.00"
    assert result.json()["price_per_ton"] == "540.00"
    assert c.get("/api/v1/me/proposals", headers=ch).json()["total"] == 1
    received = c.get(f"/api/v1/bids/{b['id']}/proposals", headers=sh).json()
    assert len(received) == 1 and received[0]["carrier_name"] == "carrier"
    assert c.get(f"/api/v1/demands/{d['id']}", headers=sh).json()["proposal_count"] == 1
    assert c.get("/api/v1/demands", headers=sh).json()["counts"] == {"QUOTATION": 1}


def test_role_and_company_boundaries(world):
    c = world["client"]
    d, b = setup_bid(world)
    sh, ch, other = (
        world["shipper"]["headers"],
        world["carrier"]["headers"],
        world["other_shipper"]["headers"],
    )
    assert (
        c.post("/api/v1/demands", headers=ch, json=demand_payload(world)).status_code
        == 403
    )
    assert c.post(f"/api/v1/bids/{b['id']}/publish", headers=ch).status_code == 403
    assert (
        c.post(
            f"/api/v1/opportunities/{b['id']}/proposals",
            headers=sh,
            json=proposal_payload(world),
        ).status_code
        == 403
    )
    for endpoint in [
        f"/demands/{d['id']}",
        f"/bids/{b['id']}",
        f"/bids/{b['id']}/proposals",
    ]:
        assert c.get("/api/v1" + endpoint, headers=other).status_code == 404
    assert (
        c.patch(
            f"/api/v1/demands/{d['id']}", headers=other, json={"product": "Ureia"}
        ).status_code
        == 404
    )
    assert c.get("/api/v1/demands", headers=other).json()["total"] == 0
    assert (
        c.get(
            "/api/v1/opportunities", headers=world["other_carrier"]["headers"]
        ).json()["total"]
        == 0
    )
    assert (
        c.get(
            f"/api/v1/opportunities/{b['id']}",
            headers=world["other_carrier"]["headers"],
        ).status_code
        == 404
    )
    assert c.get(f"/api/v1/bids/{b['id']}/proposals", headers=ch).status_code == 403
    assert (
        c.post("/api/v1/demands", headers=other, json=demand_payload(world)).status_code
        == 403
    )


def test_draft_hidden_editable_then_immutable(world):
    c = world["client"]
    d, b = setup_bid(world, publish=False)
    h = world["shipper"]["headers"]
    assert (
        c.get("/api/v1/opportunities", headers=world["carrier"]["headers"]).json()[
            "total"
        ]
        == 0
    )
    product = c.post(
        "/api/v1/products",
        headers=h,
        json={
            "company_id": world["shipper"]["company_id"],
            "code": "UREIA",
            "name": "Ureia",
            "compatible_packaging_ids": [
                world["shipper"]["catalog_ids"]["packaging_id"]
            ],
        },
    ).json()
    assert (
        c.patch(
            f"/api/v1/demands/{d['id']}", headers=h, json={"product_id": product["id"]}
        ).json()["product"]
        == "Ureia"
    )
    assert (
        c.patch(
            f"/api/v1/demands/{d['id']}", headers=h, json={"origin": None}
        ).status_code
        == 422
    )
    assert c.post(f"/api/v1/bids/{b['id']}/publish", headers=h).status_code == 200
    assert c.post(f"/api/v1/bids/{b['id']}/publish", headers=h).status_code == 200
    assert (
        c.patch(
            f"/api/v1/demands/{d['id']}", headers=h, json={"volume": "1"}
        ).status_code
        == 409
    )


def test_proposal_cannot_spoof_membership_or_duplicate(world):
    c = world["client"]
    _, b = setup_bid(world)
    h = world["carrier"]["headers"]
    url = f"/api/v1/opportunities/{b['id']}/proposals"
    payload = proposal_payload(world)
    assert (
        c.post(
            url,
            headers=h,
            json=payload | {"membership_id": world["other_carrier"]["membership_id"]},
        ).status_code
        == 403
    )
    assert (
        c.post(
            url,
            headers=h,
            json=payload | {"carrier_company_id": world["other_carrier"]["company_id"]},
        ).status_code
        == 422
    )
    assert c.post(url, headers=h, json=payload).status_code == 201
    assert c.post(url, headers=h, json=payload).status_code == 409
    assert (
        c.get("/api/v1/me/proposals", headers=world["other_carrier"]["headers"]).json()[
            "total"
        ]
        == 0
    )


def test_expired_round_rejects_proposal_and_allows_new_round(world):
    c = world["client"]
    d, b = setup_bid(world)
    with Session(world["engine"]) as db:
        bid = db.get(Bid, UUID(b["id"]))
        bid.publication_date = datetime.now(UTC) - timedelta(days=3)
        bid.deadline = datetime.now(UTC) - timedelta(days=1)
        db.commit()
    h = world["shipper"]["headers"]
    assert c.get("/api/v1/demands", headers=h).json()["counts"] == {"DECISION": 1}
    assert (
        c.post(
            f"/api/v1/opportunities/{b['id']}/proposals",
            headers=world["carrier"]["headers"],
            json=proposal_payload(world),
        ).status_code
        == 409
    )
    response = c.post(
        f"/api/v1/demands/{d['id']}/bids",
        headers=h,
        json={
            "deadline": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
            "carrier_company_ids": [world["carrier"]["company_id"]],
        },
    )
    assert response.status_code == 201 and response.json()["round_number"] == 2


def test_filters_and_minimum_validity(world):
    c = world["client"]
    _, b = setup_bid(world)
    sh, ch = world["shipper"]["headers"], world["carrier"]["headers"]
    for path, headers in [("/demands", sh), ("/opportunities", ch)]:
        assert (
            c.get("/api/v1" + path + "?origin=São&product=KCL", headers=headers).json()[
                "total"
            ]
            == 1
        )
        assert (
            c.get("/api/v1" + path + "?destination=Nowhere", headers=headers).json()[
                "total"
            ]
            == 0
        )
        assert (
            c.get("/api/v1" + path + "?volume_min=97", headers=headers).json()["total"]
            == 0
        )
    url = f"/api/v1/opportunities/{b['id']}/proposals"
    assert (
        c.post(
            url,
            headers=ch,
            json=proposal_payload(world)
            | {"validity_date": str(datetime.now(UTC).date())},
        ).status_code
        == 422
    )
    assert (
        c.post(
            url, headers=ch, json=proposal_payload(world) | {"freight_value": "1.001"}
        ).status_code
        == 422
    )
    assert (
        c.post(
            url, headers=ch, json=proposal_payload(world) | {"freight_value": "NaN"}
        ).status_code
        == 422
    )
    assert c.post(url, headers=ch, json=proposal_payload(world)).status_code == 201
    assert (
        c.get("/api/v1/me/proposals?value_min=60000", headers=ch).json()["total"] == 0
    )
    assert (
        c.get("/api/v1/me/proposals?value_max=60000", headers=ch).json()["total"] == 1
    )


def test_inactive_membership_and_branch_isolation(world):
    c = world["client"]
    d, _ = setup_bid(world)
    h = world["shipper"]["headers"]
    with Session(world["engine"]) as db:
        company_id = db.get(Demand, UUID(d["id"])).company_id
        other_branch = Branch(
            company_id=company_id,
            name="Other",
            city="Blumenau",
            state="SC",
            is_active=True,
        )
        db.add(other_branch)
        db.flush()
        branch_id = str(other_branch.id)
        db.commit()
    assert (
        c.post(
            "/api/v1/demands",
            headers=h,
            json=demand_payload(world) | {"branch_id": branch_id},
        ).status_code
        == 403
    )
    with Session(world["engine"]) as db:
        membership = db.scalar(
            select(CompanyMembership).where(
                CompanyMembership.user_profile_id == world["shipper"]["profile_id"]
            )
        )
        membership.is_active = False
        db.commit()
    assert c.get("/api/v1/demands", headers=h).json()["total"] == 0
    assert c.get(f"/api/v1/demands/{d['id']}", headers=h).status_code == 404
    assert (
        c.post("/api/v1/demands", headers=h, json=demand_payload(world)).status_code
        == 403
    )


def test_two_invited_carriers_only_see_own_proposal(world):
    c = world["client"]
    d, b = setup_bid(world, publish=False)
    sh = world["shipper"]["headers"]
    payload = {
        "deadline": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
        "carrier_company_ids": [
            world["carrier"]["company_id"],
            world["other_carrier"]["company_id"],
        ],
    }
    assert (
        c.patch(f"/api/v1/bids/{b['id']}", headers=sh, json=payload).status_code == 200
    )
    assert c.post(f"/api/v1/bids/{b['id']}/publish", headers=sh).status_code == 200
    assert (
        c.patch(f"/api/v1/bids/{b['id']}", headers=sh, json=payload).status_code == 409
    )
    for name in ["carrier", "other_carrier"]:
        data = proposal_payload(world) | {
            "membership_id": world[name]["membership_id"],
            "carrier_branch_id": world[name]["branch_id"],
        }
        assert (
            c.post(
                f"/api/v1/opportunities/{b['id']}/proposals",
                headers=world[name]["headers"],
                json=data,
            ).status_code
            == 201
        )
    for name in ["carrier", "other_carrier"]:
        result = c.get(
            f"/api/v1/opportunities/{b['id']}", headers=world[name]["headers"]
        ).json()
        assert len(result["my_proposals"]) == 1
        assert (
            result["my_proposals"][0]["carrier_company_id"] == world[name]["company_id"]
        )
    assert len(c.get(f"/api/v1/bids/{b['id']}/proposals", headers=sh).json()) == 2
    assert (
        c.get("/api/v1/demands", params={"q": d["code"]}, headers=sh).json()["total"]
        == 1
    )
    directory = c.get("/api/v1/quotation/shippers", headers=world["carrier"]["headers"])
    assert directory.json() == [
        {"id": world["shipper"]["company_id"], "name": "shipper"}
    ]


@pytest.mark.parametrize("unit", ["l", "kg", "sc", "un"])
def test_per_ton_cannot_price_other_units_in_any_bid_transition(world, unit):
    client = world["client"]
    demand, bid = setup_bid(world, publish=False)
    shipper = world["shipper"]["headers"]
    # Legacy data may predate the new API validation. Test transitions too.
    with Session(world["engine"]) as db:
        row = db.get(Demand, UUID(demand["id"]))
        row.unit = unit
        db.commit()
    payload = {
        "deadline": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
        "carrier_company_ids": [world["carrier"]["company_id"]],
        "pricing_basis": "PER_TON",
    }
    responses = [
        client.post(
            f"/api/v1/demands/{demand['id']}/bids", headers=shipper, json=payload
        ),
        client.patch(f"/api/v1/bids/{bid['id']}", headers=shipper, json=payload),
    ]
    with Session(world["engine"]) as db:
        row = db.get(Bid, UUID(bid["id"]))
        row.pricing_basis = "PER_TON"
        db.commit()
    responses.append(client.post(f"/api/v1/bids/{bid['id']}/publish", headers=shipper))
    with Session(world["engine"]) as db:
        row = db.get(Bid, UUID(bid["id"]))
        row.status = "OPEN"
        row.publication_date = datetime.now(UTC)
        db.commit()
    responses.append(
        client.post(
            f"/api/v1/opportunities/{bid['id']}/proposals",
            headers=world["carrier"]["headers"],
            json=proposal_payload(world),
        )
    )
    for response in responses:
        assert response.status_code == 422
        assert "toneladas" in response.json()["detail"]
