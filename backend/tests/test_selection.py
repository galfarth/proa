# ruff: noqa: F811
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from sqlalchemy import inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, configure_mappers
from test_auth import app_db, identity  # noqa: F401
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401

from app.models.bid_selection import BidSelection
from app.models.quotation import BidCarrier, Proposal


def proposals(world):
    _, bid = setup_bid(world)
    client = world["client"]
    with Session(world["engine"]) as db:
        db.add(
            BidCarrier(
                bid_id=UUID(bid["id"]),
                carrier_company_id=UUID(world["other_carrier"]["company_id"]),
            )
        )
        db.commit()
    rows = []
    for actor in ["carrier", "other_carrier"]:
        payload = proposal_payload(world) | {
            "membership_id": world[actor]["membership_id"],
            "carrier_branch_id": world[actor]["branch_id"],
        }
        response = client.post(
            f"/api/v1/opportunities/{bid['id']}/proposals",
            headers=world[actor]["headers"],
            json=payload,
        )
        assert response.status_code == 201, response.text
        rows.append(response.json())
    return bid, rows


def choose(w, bid, p, actor="shipper", justification="Condição comercial"):
    return w["client"].post(
        f"/api/v1/proposals/{p['id']}/select",
        headers=w[actor]["headers"],
        json={"bid_id": bid["id"], "justification": justification},
    )


def test_decision_reverse_reselect_snapshot_and_privacy(world):
    bid, rows = proposals(world)
    c, h = world["client"], world["shipper"]["headers"]
    path = f"/api/v1/bids/{bid['id']}"
    comparison = c.get(path + "/comparison", headers=h).json()
    assert comparison["lowest_price"] == "51840.00"
    assert all(
        p["is_price_tied"] and p["is_lowest_price"] for p in comparison["proposals"]
    )
    assert choose(world, bid, rows[0], justification=" ").status_code == 422
    result = choose(world, bid, rows[0])
    assert result.status_code == 201, result.text
    snapshot = result.json()["decision_snapshot"]
    assert snapshot["freight_value"] == "51840.00"
    assert snapshot["vehicle_type_id"] == world["vehicle_type_id"]
    assert choose(world, bid, rows[1]).status_code == 409
    assert c.get(path, headers=h).json()["status"] == "AWARDED"
    assert [p["status"] for p in c.get(path + "/proposals", headers=h).json()] == [
        "SELECTED",
        "NOT_SELECTED",
    ]
    for actor, status in [("carrier", "SELECTED"), ("other_carrier", "NOT_SELECTED")]:
        response = c.get(
            "/api/v1/me/proposals?status=" + status, headers=world[actor]["headers"]
        )
        assert response.json()["total"] == 1
        assert response.json()["items"][0]["status"] == status
        assert "justification" not in response.text
        assert "decision_snapshot" not in response.text
    assert (
        c.post(path + "/selection/reverse", headers=h, json={"reason": " "}).status_code
        == 422
    )
    assert (
        c.post(
            path + "/selection/reverse",
            headers=h,
            json={"reason": "Reavaliar disponibilidade"},
        ).status_code
        == 200
    )
    assert c.get(path, headers=h).json()["status"] == "UNDER_REVIEW"
    assert all(
        p["status"] == "SUBMITTED" for p in c.get(path + "/proposals", headers=h).json()
    )
    assert choose(world, bid, rows[1]).status_code == 201
    history = c.get(path + "/selection", headers=h).json()
    assert len(history["history"]) == 2
    assert history["history"][1]["decision_snapshot"] == snapshot
    assert history["history"][1]["reversal_reason"] == "Reavaliar disponibilidade"
    assert history["active"]["proposal_id"] == rows[1]["id"]


@pytest.mark.parametrize("actor,expected", [("carrier", 403), ("other_shipper", 404)])
def test_selection_authorization(world, actor, expected):
    bid, rows = proposals(world)
    c, h = world["client"], world[actor]["headers"]
    path = f"/api/v1/bids/{bid['id']}"
    for suffix in ["/comparison", "/selection"]:
        assert c.get(path + suffix, headers=h).status_code == expected
    assert choose(world, bid, rows[0], actor=actor).status_code == expected
    assert (
        c.post(
            path + "/selection/reverse", headers=h, json={"reason": "Teste"}
        ).status_code
        == expected
    )


@pytest.mark.parametrize("state", ["EXPIRED", "WITHDRAWN"])
def test_unselectable_states_and_expiry_filters(world, state):
    bid, rows = proposals(world)
    with Session(world["engine"]) as db:
        row = db.get(Proposal, UUID(rows[0]["id"]))
        if state == "EXPIRED":
            row.validity_date = datetime.now(UTC).date() - timedelta(days=1)
        else:
            row.status = state
        db.commit()
    assert choose(world, bid, rows[0]).status_code == 409
    own = (
        world["client"]
        .get(
            "/api/v1/me/proposals?status=" + state, headers=world["carrier"]["headers"]
        )
        .json()
    )
    assert own["total"] == 1 and own["items"][0]["status"] == state
    assert choose(world, bid, rows[1]).status_code == 201
    world["client"].post(
        f"/api/v1/bids/{bid['id']}/selection/reverse",
        headers=world["shipper"]["headers"],
        json={"reason": "Teste"},
    )
    with Session(world["engine"]) as db:
        assert db.get(Proposal, UUID(rows[0]["id"])).status == state


def test_metadata_composite_fk_and_partial_unique(world):
    configure_mappers()
    bid, rows = proposals(world)
    _, other_bid = setup_bid(world)
    assert choose(world, other_bid, rows[0]).status_code == 404
    assert choose(world, bid, rows[0]).status_code == 201
    with Session(world["engine"]) as db:
        old = db.scalar(select(BidSelection))
        values = dict(
            proposal_id=old.proposal_id,
            selected_by=old.selected_by,
            selected_at=old.selected_at,
            justification="Teste",
            decision_snapshot=old.decision_snapshot,
        )
        db.add(BidSelection(bid_id=UUID(other_bid["id"]), **values))
        with pytest.raises(IntegrityError):
            db.flush()
        db.rollback()
        db.add(BidSelection(bid_id=UUID(bid["id"]), **values))
        with pytest.raises(IntegrityError):
            db.flush()
        db.rollback()
    foreign_keys = inspect(world["engine"]).get_foreign_keys("bid_selections")
    assert sum(fk["referred_table"] == "proposals" for fk in foreign_keys) == 1


def test_contract_link_blocks_reversal(world):
    bid, rows = proposals(world)
    decision = choose(world, bid, rows[0]).json()
    created = world["client"].post(
        f"/api/v1/selections/{decision['id']}/contract",
        headers=world["shipper"]["headers"],
    )
    assert created.status_code == 200, created.text
    response = world["client"].post(
        f"/api/v1/bids/{bid['id']}/selection/reverse",
        headers=world["shipper"]["headers"],
        json={"reason": "Teste"},
    )
    assert response.status_code == 409


@pytest.mark.parametrize("mode", ["SEALED", "TARGET", "RANKING"])
def test_bid_modalities_disclose_only_intended_facts(world, mode):
    bid, rows = proposals(world)
    from app.models.quotation import Bid

    with Session(world["engine"]) as db:
        row = db.get(Bid, UUID(bid["id"]))
        row.quotation_mode = mode
        row.pricing_basis = "PER_TON"
        row.procurement_type = "SCHEDULED_VOLUME"
        db.commit()
    result = (
        world["client"]
        .get(f"/api/v1/opportunities/{bid['id']}", headers=world["carrier"]["headers"])
        .json()
    )
    assert result["quotation_mode"] == mode
    assert result["pricing_basis"] == "PER_TON"
    assert result["disclosed_target"] == ("52800.00" if mode == "TARGET" else None)
    assert result["own_price_rank"] == (1 if mode == "RANKING" else None)
    assert len(result["my_proposals"]) == 1
    assert rows[1]["id"] not in str(result)
    page = world["client"].get(
        "/api/v1/opportunities", headers=world["carrier"]["headers"]
    )
    assert page.status_code == 200, page.text
    assert page.json()["items"] == [result]
    assert rows[1]["id"] not in page.text
