from uuid import uuid4

from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401


def test_fleet_scope_and_integrity(world):  # noqa: F811
    c = world["client"]
    carrier, other, shipper = (
        world[k] for k in ["carrier", "other_carrier", "shipper"]
    )
    root = f"/api/v1/companies/{carrier['company_id']}/fleet"
    body = {
        "vehicle_type_id": world["vehicle_type_id"],
        "ownership": "OWN",
        "capacity_t": "32.5",
        "axle_count": 6,
    }
    assert (
        c.post(root + "/capabilities", headers=other["headers"], json=body).status_code
        == 403
    )
    assert c.get(root + "/capabilities", headers=shipper["headers"]).status_code == 403
    r = c.post(root + "/capabilities", headers=carrier["headers"], json=body)
    assert r.status_code == 201, r.text
    capability = r.json()
    assert capability["capacity_t"] == "32.500"
    found = c.get(
        "/api/v1/prospecting",
        headers=shipper["headers"],
        params={
            "company_id": shipper["company_id"],
            "branch_id": shipper["branch_id"],
            "vehicle_type_id": world["vehicle_type_id"],
            "capacity_min": "32",
        },
    )
    assert found.status_code == 200, found.text
    assert found.json()["items"][0]["declared_capacity"] == "32.500"
    assert "plate" not in found.text
    vehicle = {"capability_id": capability["id"], "plate": "abc-1234"}
    r = c.post(root + "/vehicles", headers=carrier["headers"], json=vehicle)
    assert r.status_code == 201, r.text
    saved = r.json()
    assert saved["plate"] == "ABC1234" and saved["code"].startswith("VEI-")
    assert (
        c.post(root + "/vehicles", headers=carrier["headers"], json=vehicle).status_code
        == 409
    )
    assert (
        c.put(
            root + "/vehicles/" + saved["id"],
            headers=carrier["headers"],
            json={**vehicle, "code": "VEI-FAKE"},
        ).status_code
        == 422
    )
    assert c.get(root + "/vehicles", headers=other["headers"]).status_code == 403
    other_root = f"/api/v1/companies/{other['company_id']}/fleet"
    assert (
        c.post(
            other_root + "/vehicles", headers=other["headers"], json=vehicle
        ).status_code
        == 404
    )
    assert (
        c.post(
            root + "/capabilities",
            headers=carrier["headers"],
            json={**body, "vehicle_type_id": str(uuid4())},
        ).status_code
        == 422
    )
    assert (
        c.post(
            root + "/capabilities",
            headers=carrier["headers"],
            json={**body, "capacity_t": "-1"},
        ).status_code
        == 422
    )
    assert (
        c.post(
            root + "/capabilities",
            headers=carrier["headers"],
            json={
                **body,
                "available_from": "2026-10-20",
                "available_until": "2026-10-10",
            },
        ).status_code
        == 422
    )
    assert (
        c.put(
            root + "/vehicles/" + saved["id"],
            headers=carrier["headers"],
            json={**vehicle, "is_available": False},
        ).status_code
        == 200
    )
    assert (
        c.get(root + "/vehicles", headers=carrier["headers"]).json()["items"][0][
            "is_available"
        ]
        is False
    )


def test_implements_are_admin_maintained(world, identity):  # noqa: F811
    from test_administration import admin

    _, headers = admin(world, identity)
    client = world["client"]
    body = {"name": "Baú de teste"}
    assert (
        client.post(
            "/api/v1/vehicle-implements", headers=world["carrier"]["headers"], json=body
        ).status_code
        == 403
    )
    created = client.post("/api/v1/vehicle-implements", headers=headers, json=body)
    assert created.status_code == 201, created.text
    assert created.json()["code"].startswith("IMP-")
    assert (
        client.patch(
            "/api/v1/vehicle-implements/" + created.json()["id"],
            headers=headers,
            json={"is_active": False},
        ).status_code
        == 200
    )
