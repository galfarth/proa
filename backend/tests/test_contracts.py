# ruff: noqa: F811
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401
from test_selection import choose, proposals

from app.models.quotation import Proposal


def make_contract(world):
    bid, rows = proposals(world)
    decision = choose(world, bid, rows[0]).json()
    result = world["client"].post(
        f"/api/v1/selections/{decision['id']}/contract",
        headers=world["shipper"]["headers"],
    )
    assert result.status_code == 200, result.text
    return result.json(), decision


def test_contract_lifecycle_snapshot_isolation(world):
    contract, decision = make_contract(world)
    c, h = world["client"], world["shipper"]["headers"]
    path = f"/api/v1/contracts/{contract['id']}"
    assert contract["status"] == "DRAFT"
    assert contract["remaining_volume"] == "96.000"
    assert (
        c.post(f"/api/v1/selections/{decision['id']}/contract", headers=h).json()["id"]
        == contract["id"]
    )
    for actor in ["other_shipper", "other_carrier"]:
        assert c.get(path, headers=world[actor]["headers"]).status_code == 404
        assert (
            c.get("/api/v1/contracts", headers=world[actor]["headers"]).json()["total"]
            == 0
        )
    assert c.get(path, headers=world["carrier"]["headers"]).status_code == 200
    assert (
        c.post(path + "/activate", headers=world["carrier"]["headers"]).status_code
        == 403
    )
    with Session(world["engine"]) as db:
        db.get(Proposal, UUID(contract["proposal_id"])).freight_value = 999
        db.commit()
    assert c.get(path, headers=h).json()["freight_value"] == "51840.00"
    today = datetime.now(UTC).date()
    payload = {
        "valid_from": str(today),
        "valid_until": str(today + timedelta(days=20)),
        "notes": "Desenvolvimento",
    }
    assert c.patch(path, headers=h, json=payload).status_code == 200
    # Activation records the operational CT-e for the whole contracted volume.
    assert c.post(path + "/activate", headers=h).json()["status"] == "COMPLETED"
    assert c.patch(path, headers=h, json=payload).status_code == 409
    assert c.post(path + "/cancel", headers=h, json={"reason": " "}).status_code == 422
    assert (
        c.post(path + "/cancel", headers=h, json={"reason": "Teste controlado"}).json()[
            "status"
        ]
        == "CANCELLED"
    )
    assert c.post(path + "/activate", headers=h).status_code == 409


def test_reversed_selection_cannot_contract(world):
    bid, rows = proposals(world)
    decision = choose(world, bid, rows[0]).json()
    c, h = world["client"], world["shipper"]["headers"]
    assert (
        c.post(
            f"/api/v1/bids/{bid['id']}/selection/reverse",
            headers=h,
            json={"reason": "Teste"},
        ).status_code
        == 200
    )
    assert (
        c.post(f"/api/v1/selections/{decision['id']}/contract", headers=h).status_code
        == 409
    )
