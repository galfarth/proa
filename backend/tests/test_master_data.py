# ruff: noqa: F811
"""Phase 2C behavior and actual database constraints (SQLite local suite)."""

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import (  # noqa: F401
    demand_payload,
    proposal_payload,
    setup_bid,
    world,
)

from app.models.master_data import Product, Route, Unit
from app.models.quotation import Demand, Proposal
from app.models.user_profile import ProfileType, UserProfile


def create(world, resource, body, actor="shipper"):
    return world["client"].post(
        f"/api/v1/{resource}",
        headers=world[actor]["headers"],
        json={"company_id": world[actor]["company_id"], **body},
    )


def test_catalog_crud_scope_search_pagination_and_inactivation(world):
    c, h = world["client"], world["shipper"]["headers"]
    record = create(
        world,
        "locations",
        {
            "name": "Novo porto",
            "location_type": "PORT",
            "city": "Santos",
            "state": "SP",
        },
    )
    assert record.status_code == 201, record.text
    row = record.json()
    assert row["code"] == "LOC-000001"
    url = "/api/v1/locations/" + row["id"]
    assert c.get(url, headers=world["other_shipper"]["headers"]).status_code == 404
    assert (
        c.patch(url, headers=h, json={"name": "Porto revisado"}).json()["name"]
        == "Porto revisado"
    )
    assert (
        c.patch(
            url, headers=h, json={"company_id": world["other_shipper"]["company_id"]}
        ).status_code
        == 422
    )
    assert c.patch(url, headers=h, json={"is_active": False}).status_code == 200
    params = {
        "company_id": world["shipper"]["company_id"],
        "q": "LOC-000001",
        "active": "true",
    }
    assert c.get("/api/v1/locations", headers=h, params=params).json()["total"] == 0
    params["active"] = "false"
    assert c.get("/api/v1/locations", headers=h, params=params).json()["total"] == 1
    assert c.get(url, headers=h).json()["is_active"] is False
    assert c.patch(url, headers=h, json={"is_active": True}).status_code == 200
    immutable = c.patch(url, headers=h, json={"code": "LOC-999999"})
    assert immutable.status_code == 409, immutable.text
    assert c.get(url, headers=h).json()["code"] == "LOC-000001"
    assert c.delete(url, headers=h).status_code == 405
    assert (
        c.get(
            "/api/v1/locations",
            headers=h,
            params={"company_id": world["other_shipper"]["company_id"]},
        ).status_code
        == 403
    )
    page = c.get(
        "/api/v1/locations",
        headers=h,
        params={
            "company_id": world["shipper"]["company_id"],
            "page_size": 1,
            "page": 2,
        },
    ).json()
    assert page["total"] == 3 and len(page["items"]) == 1 and page["page"] == 2
    next_record = create(
        world,
        "locations",
        {"code": "LOC-000001", "name": "Próximo local", "location_type": "OTHER"},
    )
    assert next_record.status_code == 201 and next_record.json()["code"] == "LOC-000002"
    other_company = create(
        world,
        "locations",
        {"code": "LOC-999999", "name": "Outra empresa", "location_type": "OTHER"},
        "other_shipper",
    )
    assert (
        other_company.status_code == 201
        and other_company.json()["code"] == "LOC-000001"
    )


def test_private_master_data_resources_assign_their_own_code_prefixes(world):
    location = create(
        world,
        "locations",
        {"code": "MANUAL", "name": "Local do cliente", "location_type": "CUSTOMER"},
    )
    destination = create(
        world,
        "locations",
        {"name": "Destino da carga", "location_type": "WAREHOUSE"},
    )
    packaging = create(world, "packagings", {"name": "Big bag"})
    assert (
        location.status_code == destination.status_code == packaging.status_code == 201
    )
    assert location.json()["code"].startswith("LOC-")
    assert destination.json()["code"].startswith("LOC-")
    assert packaging.json()["code"].startswith("EMB-")
    product = create(
        world,
        "products",
        {
            "name": "Fertilizante",
            "default_packaging_id": packaging.json()["id"],
            "compatible_packaging_ids": [packaging.json()["id"]],
        },
    )
    assert product.status_code == 201, product.text
    assert product.json()["code"].startswith("PRD-")
    route = create(
        world,
        "routes",
        {
            "name": "Rota do produto",
            "origin_location_id": location.json()["id"],
            "destination_location_id": destination.json()["id"],
            "distance_km": "100.000",
        },
    )
    assert route.status_code == 201, route.text
    assert route.json()["code"].startswith("ROT-")


def test_global_controlled_catalogs_and_optional_vehicle(world, identity):  # noqa: F811
    c, h = world["client"], world["shipper"]["headers"]
    unit = {
        "name": "Quilogramas",
        "symbol": "kg",
        "measurement_dimension": "MASS",
        "decimal_precision": 3,
    }
    assert c.post("/api/v1/units", headers=h, json=unit).status_code == 403
    with Session(world["engine"]) as db:
        admin = UserProfile(
            auth_user_id=uuid4(),
            email="admin@example.test",
            display_name="Admin",
            profile_type=ProfileType.ADMIN,
            is_active=True,
        )
        db.add(admin)
        db.flush()
        ah = {"Authorization": "Bearer " + identity(admin.auth_user_id)}
        db.commit()
    result = c.post("/api/v1/units", headers=ah, json=unit)
    assert result.status_code == 201, result.text
    assert result.json()["code"].startswith("UNI-")
    assert (
        c.patch(
            "/api/v1/units/" + result.json()["id"], headers=ah, json={"symbol": "g"}
        ).status_code
        == 409
    )
    demand = demand_payload(world) | {"unit_id": result.json()["id"], "unit": "kg"}
    saved = c.post("/api/v1/demands", headers=h, json=demand)
    assert saved.status_code == 201, saved.text
    assert saved.json()["unit"] == "kg"
    demand, bid = setup_bid(world)
    assert demand["vehicle_type_id"] is None
    proposal = c.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=world["carrier"]["headers"],
        json=proposal_payload(world) | {"vehicle_type_id": world["vehicle_type_id"]},
    )
    assert proposal.status_code == 201 and proposal.json()["vehicle_type"] == "Carreta"
    assert proposal.json()["price_per_ton"] == "540.00"


def test_new_demand_ids_cross_company_inactive_and_routes(world):
    c, h = world["client"], world["shipper"]["headers"]
    data = demand_payload(world)
    no_ids = {k: v for k, v in data.items() if k not in world["shipper"]["catalog_ids"]}
    assert c.post("/api/v1/demands", headers=h, json=no_ids).status_code == 422
    assert (
        c.post(
            "/api/v1/demands",
            headers=h,
            json=data
            | {"product_id": world["other_shipper"]["catalog_ids"]["product_id"]},
        ).status_code
        == 422
    )
    route = create(
        world,
        "routes",
        {
            "code": "R1",
            "name": "Rota 1",
            "origin_location_id": data["origin_location_id"],
            "destination_location_id": data["destination_location_id"],
        },
    )
    assert route.status_code == 201, route.text
    rid = route.json()["id"]
    assert (
        create(
            world,
            "routes",
            {
                "code": "R2",
                "name": "Rota 2",
                "origin_location_id": data["origin_location_id"],
                "destination_location_id": data["destination_location_id"],
            },
        ).status_code
        == 201
    )
    assert (
        c.post(
            "/api/v1/demands",
            headers=h,
            json=data
            | {"route_id": rid, "destination_location_id": data["origin_location_id"]},
        ).status_code
        == 422
    )
    result = c.post(
        "/api/v1/demands", headers=h, json=data | {"route_id": rid, "product": "spoof"}
    )
    assert result.status_code == 201 and result.json()["product"] == "KCL"
    did = result.json()["id"]
    assert (
        c.patch(
            "/api/v1/products/" + data["product_id"],
            headers=h,
            json={"name": "Nome atualizado", "is_active": False},
        ).status_code
        == 200
    )
    assert c.get("/api/v1/demands/" + did, headers=h).json()["product"] == "KCL"
    assert c.post("/api/v1/demands", headers=h, json=data).status_code == 422
    assert (
        c.patch(
            "/api/v1/demands/" + did,
            headers=h,
            json={"operational_notes": "Preservar referências"},
        ).status_code
        == 200
    )
    for field in [
        "product_id",
        "origin_location_id",
        "destination_location_id",
        "route_id",
    ]:
        assert (
            c.get(
                "/api/v1/demands",
                headers=h,
                params={field: (data | {"route_id": rid})[field]},
            ).json()["total"]
            == 1
        )
        assert (
            c.get("/api/v1/demands", headers=h, params={field: str(uuid4())}).json()[
                "total"
            ]
            == 0
        )


def test_database_blocks_cross_tenant_references_and_route_changes(world):
    data, _ = setup_bid(world)
    with Session(world["engine"]) as db:
        row = db.get(Demand, UUID(data["id"]))
        row.product_id = UUID(world["other_shipper"]["catalog_ids"]["product_id"])
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        product = db.get(Product, UUID(data["product_id"]))
        db.delete(product)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        route = Route(
            company_id=UUID(data["company_id"]),
            created_by=world["shipper"]["profile_id"],
            code="BAD",
            name="Inválida",
            origin_location_id=UUID(data["origin_location_id"]),
            destination_location_id=UUID(
                world["other_shipper"]["catalog_ids"]["destination_location_id"]
            ),
        )
        db.add(route)
        with pytest.raises(IntegrityError):
            db.commit()


def test_carrier_catalog_is_limited_to_invited_operations(world):
    c, h = world["client"], world["carrier"]["headers"]
    params = {"company_id": world["carrier"]["company_id"], "context": "opportunities"}
    assert c.get("/api/v1/products", headers=h, params=params).json()["total"] == 0
    _, bid = setup_bid(world)
    assert c.get("/api/v1/products", headers=h, params=params).json()["total"] == 1
    assert (
        c.get(
            "/api/v1/products",
            headers=h,
            params={"company_id": world["shipper"]["company_id"]},
        ).status_code
        == 403
    )
    params["company_id"] = world["other_carrier"]["company_id"]
    assert c.get("/api/v1/products", headers=h, params=params).status_code == 403
    assert (
        create(world, "products", {"code": "PRIVATE", "name": "Não cotado"}).status_code
        == 201
    )
    params["company_id"] = world["carrier"]["company_id"]
    assert c.get("/api/v1/products", headers=h, params=params).json()["total"] == 1
    params["context"] = "proposals"
    assert c.get("/api/v1/products", headers=h, params=params).json()["total"] == 0
    c.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=h,
        json=proposal_payload(world),
    )
    assert c.get("/api/v1/products", headers=h, params=params).json()["total"] == 1


def test_legacy_bid_proposal_history_without_inferred_ids(world):
    c, h = world["client"], world["shipper"]["headers"]
    demand, bid = setup_bid(world)
    result = c.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=world["carrier"]["headers"],
        json=proposal_payload(world),
    )
    assert result.status_code == 201
    with Session(world["engine"]) as db:
        row = db.get(Demand, UUID(demand["id"]))
        for field in world["shipper"]["catalog_ids"]:
            setattr(row, field, None)
        # Simulate historical records directly, never create new text-only data.
        db.get(Proposal, UUID(result.json()["id"])).vehicle_type_id = None
        db.commit()
    legacy = c.get("/api/v1/demands/" + demand["id"], headers=h).json()
    assert legacy["origin_location_id"] is None and legacy["origin"] == demand["origin"]
    proposal = c.get(
        "/api/v1/me/proposals", headers=world["carrier"]["headers"]
    ).json()["items"][0]
    assert proposal["vehicle_type_id"] is None and proposal["vehicle_type"] == "Carreta"
    assert proposal["price_per_ton"] == "540.00"
    assert c.post(f"/api/v1/bids/{bid['id']}/publish", headers=h).status_code == 200


def test_kg_keeps_existing_no_conversion_rule(world):
    c, h = world["client"], world["shipper"]["headers"]
    with Session(world["engine"]) as db:
        unit = Unit(
            code="KG",
            name="Quilogramas",
            symbol="kg",
            measurement_dimension="MASS",
            decimal_precision=3,
        )
        db.add(unit)
        db.flush()
        uid = str(unit.id)
        db.commit()
    demand = c.post(
        "/api/v1/demands", headers=h, json=demand_payload(world) | {"unit_id": uid}
    ).json()
    bid = c.post(
        f"/api/v1/demands/{demand['id']}/bids",
        headers=h,
        json={
            "deadline": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
            "carrier_company_ids": [world["carrier"]["company_id"]],
        },
    ).json()
    c.post(f"/api/v1/bids/{bid['id']}/publish", headers=h)
    result = c.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=world["carrier"]["headers"],
        json=proposal_payload(world),
    )
    assert result.status_code == 201 and result.json()["price_per_ton"] is None


def test_new_proposal_rejects_text_vehicle(world):
    _, bid = setup_bid(world)
    c, h = world["client"], world["carrier"]["headers"]
    response = c.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=h,
        json=proposal_payload(world) | {"vehicle_type": "Carreta inventada"},
    )
    assert response.status_code == 422


def test_vehicle_duplicate_spelling_and_initial_catalog(world, identity):
    from app.services.vehicle_catalog import INITIAL_VEHICLE_TYPES, spelling_key

    assert INITIAL_VEHICLE_TYPES == {"CARRETA": "Carreta", "TRUCK": "Truck"}
    with Session(world["engine"]) as db:
        admin = UserProfile(
            auth_user_id=uuid4(),
            email="admin-spelling@example.test",
            display_name="Admin",
            profile_type=ProfileType.ADMIN,
            is_active=True,
        )
        db.add(admin)
        db.commit()
        headers = {"Authorization": "Bearer " + identity(admin.auth_user_id)}
    for name in ["carreta", "  Cárreta ", "CAR-RETA", "Car reta"]:
        r = world["client"].post(
            "/api/v1/vehicle-types",
            headers=headers,
            json={"code": "OTHER", "name": name},
        )
        assert r.status_code == 409, r.text
    assert spelling_key("Rodotrem") == spelling_key("Ródo-trem")
