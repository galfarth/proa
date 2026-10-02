# ruff: noqa: F811
from test_auth import app_db, identity  # noqa: F401
from test_contracts import make_contract
from test_quotation import world  # noqa: F401


def active_contract(world):
    row, _ = make_contract(world)
    result = world["client"].post(
        f"/api/v1/contracts/{row['id']}/activate", headers=world["shipper"]["headers"]
    )
    assert result.status_code == 200, result.text
    return result.json()


def cte_payload(contract, **changes):
    return dict(
        contract_id=contract["id"],
        number="DEV-CTE-01",
        issue_date=contract["valid_from"],
        volume="48",
        freight_value="26000",
        **changes,
    )


def test_cte_integrity_and_scope(world):
    contract = active_contract(world)
    c, h = world["client"], world["shipper"]["headers"]
    payload = cte_payload(contract, access_key="1" * 44)
    for actor, expected in [("carrier", 403), ("other_shipper", 404)]:
        assert (
            c.post(
                "/api/v1/ctes", headers=world[actor]["headers"], json=payload
            ).status_code
            == expected
        )
    result = c.post("/api/v1/ctes", headers=h, json=payload)
    assert result.status_code == 200, result.text
    row = result.json()
    assert row["validation_status"] == "PENDING"
    path = "/api/v1/ctes/" + row["id"]
    assert c.get(path, headers=world["carrier"]["headers"]).status_code == 200
    assert c.get(path, headers=world["other_carrier"]["headers"]).status_code == 404
    assert (
        c.get("/api/v1/ctes", headers=world["other_shipper"]["headers"]).json()["total"]
        == 0
    )
    assert c.post("/api/v1/ctes", headers=h, json=payload).status_code == 409
    updated = c.get("/api/v1/contracts/" + contract["id"], headers=h).json()
    assert updated["consumed_volume"] == "48.000"
    assert (
        c.post(
            "/api/v1/ctes",
            headers=h,
            json={**payload, "access_key": None, "volume": "49"},
        ).status_code
        == 409
    )
    assert (
        c.post(
            "/api/v1/ctes", headers=h, json={**payload, "access_key": "invalid"}
        ).status_code
        == 422
    )
    assert (
        c.post(
            "/api/v1/ctes", headers=h, json={**payload, "access_key": None}
        ).status_code
        == 200
    )
    assert (
        c.get("/api/v1/contracts/" + contract["id"], headers=h).json()["status"]
        == "COMPLETED"
    )
    assert c.get("/api/v1/ctes?has_divergence=true", headers=h).json()["total"] == 0
