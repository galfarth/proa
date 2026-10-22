from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401

from app.models.administration import ActivityLog
from app.models.user_profile import ProfileType, UserProfile


def admin(world, identity):  # noqa: F811
    with Session(world["engine"]) as db:
        row = UserProfile(
            auth_user_id=uuid4(),
            email="admin@example.test",
            display_name="Admin",
            profile_type=ProfileType.ADMIN,
            is_active=True,
        )
        db.add(row)
        db.commit()
        return row.id, {"Authorization": "Bearer " + identity(row.auth_user_id)}


def test_company_details_scope_persistence_and_vehicle_fk(world):  # noqa: F811
    c = world["client"]
    carrier = world["carrier"]
    other = world["other_carrier"]
    endpoint = f"/api/v1/companies/{carrier['company_id']}"
    assert c.get(endpoint, headers=other["headers"]).status_code == 403
    assert c.get(endpoint, headers=carrier["headers"]).status_code == 200
    body = {
        "postal_code": "01001000",
        "street": "Praça da Sé",
        "city": "São Paulo",
        "state": "SP",
        "coverage_states": ["MT", "SC"],
        "vehicle_type_ids": [world["vehicle_type_id"]],
        "contact_name": "Contato operacional",
    }
    r = c.put(endpoint + "/details", headers=carrier["headers"], json=body)
    assert r.status_code == 200, r.text
    assert c.get(endpoint, headers=carrier["headers"]).json()["details"][
        "coverage_states"
    ] == ["MT", "SC"]
    shipper = world["shipper"]
    found = c.get(
        "/api/v1/prospecting",
        headers=shipper["headers"],
        params={
            "company_id": shipper["company_id"],
            "branch_id": shipper["branch_id"],
            "state": "MT",
            "vehicle_type_id": world["vehicle_type_id"],
        },
    )
    assert found.status_code == 200, found.text
    assert found.json()["items"][0]["coverage_states"] == ["MT", "SC"]
    assert found.json()["items"][0]["proposal_count"] == 0
    assert found.json()["items"][0]["historical_capacity"] is None
    assert (
        c.put(endpoint + "/details", headers=other["headers"], json=body).status_code
        == 403
    )
    assert (
        c.put(
            endpoint + "/details",
            headers=carrier["headers"],
            json={**body, "vehicle_type_ids": [str(uuid4())]},
        ).status_code
        == 422
    )
    assert (
        c.put(
            endpoint + "/details",
            headers=carrier["headers"],
            json={**body, "tax_id": "change"},
        ).status_code
        == 422
    )


def test_admin_management_and_self_protection(world, identity):  # noqa: F811
    c = world["client"]
    aid, headers = admin(world, identity)
    assert (
        c.get("/api/v1/admin/users", headers=world["carrier"]["headers"]).status_code
        == 403
    )
    assert c.get("/api/v1/admin/users", headers=headers).json()["total"] == 5
    assert (
        c.put(
            f"/api/v1/admin/users/{aid}",
            headers=headers,
            json={"display_name": "Admin", "is_active": False},
        ).status_code
        == 409
    )
    uid = world["carrier"]["profile_id"]
    r = c.put(
        f"/api/v1/admin/users/{uid}",
        headers=headers,
        json={"display_name": "Carrier atualizado", "is_active": True},
    )
    assert r.status_code == 200
    assert (
        c.post(
            f"/api/v1/admin/users/{uid}/memberships",
            headers=headers,
            json={"company_id": world["shipper"]["company_id"]},
        ).status_code
        == 422
    )
    assert c.get("/api/v1/admin/logs", headers=headers).json()["total"] == 1
    assert (
        c.patch(
            "/api/v1/me/profile",
            headers=world["carrier"]["headers"],
            json={"display_name": "Nome revisado", "profile_type": "ADMIN"},
        ).status_code
        == 422
    )
    assert (
        c.patch(
            "/api/v1/me/profile",
            headers=world["carrier"]["headers"],
            json={"display_name": "Nome revisado"},
        ).status_code
        == 200
    )
    with Session(world["engine"]) as db:
        assert len(db.scalars(select(ActivityLog)).all()) == 2


def test_admin_company_branch_crud_and_duplicates(world, identity):  # noqa: F811
    c = world["client"]
    _, headers = admin(world, identity)
    payload = {
        "legal_name": "Empresa Demo",
        "trade_name": "Demo",
        "tax_id": "11222333000181",
        "company_type": "CARRIER",
    }
    r = c.post("/api/v1/admin/companies", headers=headers, json=payload)
    assert r.status_code == 201, r.text
    cid = r.json()["id"]
    assert (
        c.post("/api/v1/admin/companies", headers=headers, json=payload).status_code
        == 409
    )
    r = c.post(
        f"/api/v1/admin/companies/{cid}/branches",
        headers=headers,
        json={"name": "Matriz", "city": "Santos", "state": "SP"},
    )
    assert r.status_code == 201, r.text
    assert r.json()["code"] == "FIL-000001"
    branch_id = r.json()["id"]
    immutable = c.put(
        f"/api/v1/admin/companies/{cid}/branches/{branch_id}",
        headers=headers,
        json={"code": "FIL-000099", "name": "Matriz", "city": "Santos", "state": "SP"},
    )
    assert immutable.status_code == 409, immutable.text
    company_view = c.get(f"/api/v1/companies/{cid}", headers=headers).json()
    assert company_view["branches"][0]["code"] == "FIL-000001"
    assert len(company_view["branches"]) == 1
    assert (
        c.put(
            f"/api/v1/admin/companies/{cid}",
            headers=headers,
            json={**payload, "company_type": "SHIPPER"},
        ).status_code
        == 409
    )


def test_admin_analytics_restricts_profile_and_counts_records(world, identity):  # noqa: F811
    _, headers = admin(world, identity)
    client = world["client"]
    path = "/api/v1/admin/analytics"
    for role in ["shipper", "carrier"]:
        assert client.get(path, headers=world[role]["headers"]).status_code == 403
    response = client.get(path, headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["profiles"]["ADMIN"] == 1
    assert data["companies"]["active"] >= 4
    assert "financial" not in data
    assert data["event_period_days"] == 30
