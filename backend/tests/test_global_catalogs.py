# ruff: noqa: F811
"""Global catalog administration, operational read access and unit stability."""

from uuid import uuid4

import pytest
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401

from app.models.user_profile import ProfileType, UserProfile

CATALOGS = [
    pytest.param(
        "units",
        {
            "name": "Quilograma",
            "symbol": "kg",
            "measurement_dimension": "MASS",
            "decimal_precision": 3,
        },
        {"name": "Quilogramas"},
        id="units",
    ),
    pytest.param(
        "vehicle-types",
        {"name": "Truck", "description": "Veículo de carga", "axle_count": 3},
        {
            "name": "Bitrem 7 eixos",
            "description": "Descrição revisada",
            "category": "COMBINATION",
            "axle_count": 7,
        },
        id="vehicle-types",
    ),
]


@pytest.fixture
def catalog_actors(app_db, identity):
    client, engine = app_db
    headers = {}
    with Session(engine) as db:
        for role in ProfileType:
            subject = uuid4()
            db.add(
                UserProfile(
                    auth_user_id=subject,
                    email=f"{role.value.lower()}@catalog.example.test",
                    display_name=role.value,
                    profile_type=role,
                    is_active=True,
                )
            )
            headers[role] = {"Authorization": "Bearer " + identity(subject)}
        db.commit()
    # Global catalog access deliberately does not require company memberships.
    return client, headers


@pytest.mark.parametrize(("resource", "payload", "changes"), CATALOGS)
def test_admin_catalog_lifecycle_preserves_operational_read_access(
    catalog_actors, resource, payload, changes
):
    client, headers = catalog_actors
    admin = headers[ProfileType.ADMIN]
    collection = f"/api/v1/{resource}"
    created = client.post(collection, headers=admin, json=payload)
    assert created.status_code == 201, created.text
    row = created.json()
    assert row["code"].startswith({"units": "UNI-", "vehicle-types": "VTP-"}[resource])
    assert row["is_active"] is True
    detail = f"{collection}/{row['id']}"

    edited = client.patch(detail, headers=admin, json=changes)
    assert edited.status_code == 200, edited.text
    expected = payload | changes
    assert {field: edited.json()[field] for field in expected} == expected

    for active in [False, True]:
        response = client.patch(detail, headers=admin, json={"is_active": active})
        assert response.status_code == 200, response.text
        assert response.json()["is_active"] is active
        for actor in headers.values():
            history = client.get(detail, headers=actor)
            assert history.status_code == 200, history.text
            assert history.json()["is_active"] is active
            selected = client.get(collection, headers=actor, params={"active": active})
            assert selected.status_code == 200, selected.text
            assert selected.headers["cache-control"] == "no-store"
            assert [item["id"] for item in selected.json()["items"]] == [row["id"]]
            excluded = client.get(
                collection, headers=actor, params={"active": not active}
            )
            assert excluded.json()["total"] == 0

    assert client.delete(detail, headers=admin).status_code == 405
    assert client.get(detail, headers=admin).status_code == 200


@pytest.mark.parametrize(("resource", "payload", "changes"), CATALOGS)
@pytest.mark.parametrize("role", [ProfileType.SHIPPER, ProfileType.CARRIER])
def test_operational_profiles_cannot_mutate_global_catalogs(
    catalog_actors, resource, payload, changes, role
):
    client, headers = catalog_actors
    collection = f"/api/v1/{resource}"
    created = client.post(collection, headers=headers[ProfileType.ADMIN], json=payload)
    assert created.status_code == 201, created.text
    row = created.json()
    detail = f"{collection}/{row['id']}"

    denied = client.post(
        collection, headers=headers[role], json=payload | {"code": "NEW"}
    )
    assert denied.status_code == 403, denied.text
    for update in [changes, {"is_active": False}, {"is_active": True}]:
        denied = client.patch(detail, headers=headers[role], json=update)
        assert denied.status_code == 403, denied.text
        assert client.get(detail, headers=headers[role]).json() == row
    assert client.get(collection, headers=headers[role]).json()["total"] == 1


@pytest.mark.parametrize(("resource", "payload", "changes"), CATALOGS)
def test_global_codes_are_unique_after_normalization(
    catalog_actors, resource, payload, changes
):
    client, headers = catalog_actors
    admin = headers[ProfileType.ADMIN]
    collection = f"/api/v1/{resource}"
    created = client.post(collection, headers=admin, json=payload)
    assert created.status_code == 201, created.text
    second = client.post(
        collection, headers=admin, json=payload | {"name": "Outro cadastro"}
    )
    assert second.status_code == 201, second.text
    assert second.json()["code"] != created.json()["code"]
    forged = client.post(
        collection,
        headers=admin,
        json=payload | {"name": "Código ignorado", "code": created.json()["code"]},
    )
    assert forged.status_code == 201, forged.text
    assert forged.json()["code"] not in {created.json()["code"], second.json()["code"]}


@pytest.mark.parametrize(
    ("field", "replacement"),
    [
        ("code", "GRAMA"),
        ("symbol", "g"),
        ("measurement_dimension", "COUNT"),
        ("decimal_precision", 0),
    ],
)
def test_unit_semantics_are_immutable_and_rejected_updates_are_atomic(
    catalog_actors, field, replacement
):
    client, headers = catalog_actors
    admin = headers[ProfileType.ADMIN]
    payload = {
        "code": "KG",
        "name": "Quilogramas",
        "symbol": "kg",
        "measurement_dimension": "MASS",
        "decimal_precision": 3,
    }
    created = client.post("/api/v1/units", headers=admin, json=payload)
    assert created.status_code == 201, created.text
    row = created.json()
    detail = f"/api/v1/units/{row['id']}"
    rejected = client.patch(
        detail,
        headers=admin,
        json={field: replacement, "name": "Alterado", "is_active": False},
    )
    assert rejected.status_code == 409, rejected.text
    assert "semântica" in rejected.json()["detail"]
    assert client.get(detail, headers=admin).json() == row

    # Sending unchanged semantic fields with an allowed edit remains valid.
    accepted = client.patch(
        detail,
        headers=admin,
        json={k: v for k, v in payload.items() if k != "code"}
        | {"name": "Quilograma revisado"},
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["name"] == "Quilograma revisado"
    assert accepted.json()[field] == row[field]


def test_vehicle_type_axles_and_category_are_validated(catalog_actors):
    client, headers = catalog_actors
    admin = headers[ProfileType.ADMIN]
    for invalid in ({"axle_count": 1}, {"axle_count": 13}, {"category": "TRAILER"}):
        response = client.post(
            "/api/v1/vehicle-types", headers=admin, json={"name": "Toco"} | invalid
        )
        assert response.status_code == 422, invalid
    created = client.post(
        "/api/v1/vehicle-types", headers=admin, json={"name": "Toco 2 eixos"}
    )
    assert created.status_code == 201, created.text
    assert created.json()["category"] == "RIGID"
    assert created.json()["axle_count"] is None
