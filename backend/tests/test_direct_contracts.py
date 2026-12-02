# ruff: noqa: F811
"""Real API/database workflow with isolated fixture identities; no fiscal XML."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401
from test_selection import choose, proposals

from app.models.bid_selection import BidSelection
from app.models.company import Branch
from app.models.contract import Contract
from app.models.quotation import Bid, Demand, Proposal
from app.services.audit_checks import evaluate
from app.services.audit_evidence import capture
from app.services.audit_explanations import explain


def direct_payload(world):
    today = datetime.now(UTC).date()
    return dict(
        request_id=str(uuid4()),
        carrier_company_id=world["carrier"]["company_id"],
        carrier_branch_id=world["carrier"]["branch_id"],
        amount="51840.00",
        valid_from=str(today),
        valid_until=str(today + timedelta(days=20)),
        payment_terms="30 dias após entrega",
        adjustment="Sem reajuste",
        justification="Contratação direta para demonstração acadêmica",
        notes="Registro das condições pelo embarcador",
    )


def test_bid_direct_contract_activate_and_carrier_access_without_xml(world):
    demand, bid = setup_bid(world)
    c, h = world["client"], world["shipper"]["headers"]
    path = f"/api/v1/bids/{bid['id']}"
    options = c.get(path + "/direct-contract-options", headers=h).json()
    assert (
        len(options) == 1 and options[0]["branch_id"] == world["carrier"]["branch_id"]
    )
    payload = direct_payload(world)
    result = c.post(path + "/direct-contract", headers=h, json=payload)
    assert result.status_code == 200, result.text
    row = result.json()
    assert row["contracting_method"] == "DIRECT" and row["status"] == "DRAFT"
    assert row["proposal_id"] is None and row["bid_selection_id"] is None
    assert row["demand_id"] == demand["id"] and row["freight_value"] == "51840.00"
    assert row["commercial_snapshot"]["source"] == "SHIPPER_RECORDED"
    assert row["commercial_snapshot"]["recorded_by"] == str(
        world["shipper"]["profile_id"]
    )
    # A lost response can be retried without allocating a second contract.
    assert (
        c.post(path + "/direct-contract", headers=h, json=payload).json()["id"]
        == row["id"]
    )
    assert (
        c.post(
            path + "/direct-contract", headers=h, json=direct_payload(world)
        ).status_code
        == 409
    )
    assert c.get(path, headers=h).json()["status"] == "AWARDED"
    history = c.get(path + "/selection", headers=h).json()
    assert history["active"] is None and history["history"] == []
    assert history["direct_contract"]["id"] == row["id"]
    with Session(world["engine"]) as db:
        assert db.scalar(select(func.count()).select_from(Proposal)) == 0
        assert db.scalar(select(func.count()).select_from(BidSelection)) == 0
        assert db.scalar(select(func.count()).select_from(Contract)) == 1
        db.get(Demand, UUID(demand["id"])).payment_terms = "Alterado posteriormente"
        db.commit()
    contract_path = f"/api/v1/contracts/{row['id']}"
    assert (
        c.get(contract_path, headers=h).json()["commercial_snapshot"]["payment_terms"]
        == payload["payment_terms"]
    )
    assert (
        c.post(contract_path + "/activate", headers=h).json()["status"] == "COMPLETED"
    )
    ch = world["carrier"]["headers"]
    assert c.get(contract_path, headers=ch).status_code == 200
    assert c.get("/api/v1/contracts", headers=ch).json()["total"] == 1
    assert c.post(contract_path + "/activate", headers=ch).status_code == 403
    for actor in ["other_shipper", "other_carrier"]:
        assert c.get(contract_path, headers=world[actor]["headers"]).status_code == 404
    # Closing the round prevents later carrier proposals.
    assert (
        c.post(
            f"/api/v1/opportunities/{bid['id']}/proposals",
            headers=ch,
            json=proposal_payload(world),
        ).status_code
        == 409
    )


@pytest.mark.parametrize("actor,status", [("carrier", 403), ("other_shipper", 404)])
def test_direct_authorization(world, actor, status):
    _, bid = setup_bid(world)
    path = f"/api/v1/bids/{bid['id']}"
    c, h = world["client"], world[actor]["headers"]
    assert c.get(path + "/direct-contract-options", headers=h).status_code == status
    assert (
        c.post(
            path + "/direct-contract", headers=h, json=direct_payload(world)
        ).status_code
        == status
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("carrier_company_id", "OTHER"),
        ("carrier_branch_id", "OTHER"),
        ("amount", "0"),
        ("amount", "-1"),
        ("amount", "12.001"),
        ("justification", " "),
        ("payment_terms", " "),
        ("valid_until", "2000-01-01"),
    ],
)
def test_direct_rejects_invalid_terms_and_associations(world, field, value):
    _, bid = setup_bid(world)
    payload = direct_payload(world)
    payload[field] = (
        world["other_carrier"][field.replace("carrier_", "")]
        if value == "OTHER"
        else value
    )
    result = world["client"].post(
        f"/api/v1/bids/{bid['id']}/direct-contract",
        headers=world["shipper"]["headers"],
        json=payload,
    )
    assert result.status_code == 422, result.text
    with Session(world["engine"]) as db:
        assert db.scalar(select(func.count()).select_from(Contract)) == 0


def test_direct_inactive_branch_and_draft_bid_are_rejected(world):
    _, bid = setup_bid(world, publish=False)
    c, h = world["client"], world["shipper"]["headers"]
    path = f"/api/v1/bids/{bid['id']}/direct-contract"
    assert c.post(path, headers=h, json=direct_payload(world)).status_code == 409
    assert c.post(f"/api/v1/bids/{bid['id']}/publish", headers=h).status_code == 200
    with Session(world["engine"]) as db:
        db.get(Branch, UUID(world["carrier"]["branch_id"])).is_active = False
        db.commit()
    assert c.post(path, headers=h, json=direct_payload(world)).status_code == 422


def test_direct_per_ton_decimal_and_existing_selection(world):
    bid, rows = proposals(world)
    payload = direct_payload(world) | {"amount": "540.25"}
    with Session(world["engine"]) as db:
        db.get(Bid, UUID(bid["id"])).pricing_basis = "PER_TON"
        db.commit()
    c, h = world["client"], world["shipper"]["headers"]
    result = c.post(
        f"/api/v1/bids/{bid['id']}/direct-contract", headers=h, json=payload
    )
    assert result.status_code == 200, result.text
    assert result.json()["freight_value"] == "51864.00"
    assert result.json()["price_per_ton"] == "540.25"
    assert choose(world, bid, rows[0]).status_code == 409
    with Session(world["engine"]) as db:
        assert {p.status for p in db.scalars(select(Proposal))} == {"NOT_SELECTED"}


def test_selected_proposal_cannot_be_replaced_by_direct_hiring(world):
    bid, rows = proposals(world)
    assert choose(world, bid, rows[0]).status_code == 201
    result = world["client"].post(
        f"/api/v1/bids/{bid['id']}/direct-contract",
        headers=world["shipper"]["headers"],
        json=direct_payload(world),
    )
    assert result.status_code == 409


def test_direct_contract_audit_preserves_terms_without_selection(world):
    # Documents here are isolated fixture objects, not evidence of fiscal validity.
    _, bid = setup_bid(world)
    c, h = world["client"], world["shipper"]["headers"]
    response = c.post(
        f"/api/v1/bids/{bid['id']}/direct-contract",
        headers=h,
        json=direct_payload(world),
    )
    assert response.status_code == 200, response.text
    with Session(world["engine"]) as db:
        contract = db.get(Contract, UUID(response.json()["id"]))
        contract.status = "ACTIVE"
        invoice = SimpleNamespace(
            id=uuid4(),
            invoice_number="FIXTURE",
            total_value=contract.freight_value,
            due_date=contract.valid_until,
            carrier_company_id=contract.carrier_company_id,
            company_id=contract.company_id,
            branch_id=contract.branch_id,
            carrier_branch_id=contract.carrier_branch_id,
        )
        doc = SimpleNamespace(
            id=uuid4(),
            contract_id=contract.id,
            number="FIXTURE",
            status="REGISTERED",
            access_key=None,
            freight_value=contract.freight_value,
            volume=contract.contracted_volume,
            issue_date=contract.valid_from,
            carrier_company_id=contract.carrier_company_id,
            shipper_company_id=contract.company_id,
            imported_data={
                "unit": "t",
                "origin": contract.commercial_snapshot["origin"],
                "destination": contract.commercial_snapshot["destination"],
                "document_classification": "DEMONSTRATION_ONLY",
            },
        )
        checks, _ = evaluate(db, invoice, [doc])
        assert next(c for c in checks if c["rule"] == "ACCEPTED_PROPOSAL")["passed"]
        evidence = capture(db, invoice, [doc])
        assert evidence["selections"] == []
        contract.freight_value += Decimal("1.00")
        checks, _ = evaluate(db, invoice, [doc])
        assert not next(c for c in checks if c["rule"] == "ACCEPTED_PROPOSAL")["passed"]
        item = SimpleNamespace(
            **next(c for c in checks if c["rule"] == "ACCEPTED_PROPOSAL")
        )
        explanation = explain(SimpleNamespace(evidence=evidence), item)
        assert "contratação direta" in explanation["resolution_guidance"]
        assert "proposta aceita" not in explanation["resolution_guidance"]
