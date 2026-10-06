# ruff: noqa: F811
from test_audits import run, submitted_invoice
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401


def test_issue_carrier_treatment_isolated_and_never_approves_invoice(world):
    invoice = submitted_invoice(world)
    audit = run(world, invoice).json()
    item = next(i for i in audit["items"] if i["blocking"])
    c = world["client"]
    sh, ca = world["shipper"]["headers"], world["carrier"]["headers"]
    body = dict(audit_item_id=item["id"], responsible_party="CARRIER")
    response = c.post("/api/v1/issues", headers=sh, json=body)
    assert response.status_code == 200, response.text
    issue = response.json()
    path = "/api/v1/issues/" + issue["id"]
    assert c.post("/api/v1/issues", headers=sh, json=body).json()["id"] == issue["id"]
    assert c.post("/api/v1/issues", headers=ca, json=body).status_code == 403
    assert c.get(path, headers=ca).status_code == 200
    for other in ["other_shipper", "other_carrier"]:
        assert c.get(path, headers=world[other]["headers"]).status_code == 404
        assert (
            c.get("/api/v1/issues", headers=world[other]["headers"]).json()["total"]
            == 0
        )
    assert (
        c.post(path + "/actions", headers=ca, json={"action": "ASSUME"}).json()[
            "status"
        ]
        == "IN_PROGRESS"
    )
    assert (
        c.post(path + "/actions", headers=ca, json={"action": "RESOLVE"}).status_code
        == 422
    )
    result = c.post(
        path + "/actions",
        headers=ca,
        json={
            "action": "RESOLVE",
            "message": "Conferido na origem; documento exige revisão comercial.",
        },
    )
    assert result.json()["status"] == "RESOLVED"
    assert len(result.json()["events"]) == 3
    assert (
        c.get("/api/v1/invoices/" + invoice["id"], headers=sh).json()["status"]
        == "DIVERGENT"
    )
    repeated = run(world, invoice).json()
    assert not repeated["can_approve"]
    assert (
        c.post("/api/v1/audits/" + repeated["id"] + "/approve", headers=sh).status_code
        == 409
    )


def test_internal_issue_hidden_from_carrier_and_stale_creation_rejected(world):
    invoice = submitted_invoice(world)
    audit = run(world, invoice).json()
    blocked = [i for i in audit["items"] if i["blocking"]]
    c, sh, ca = (
        world["client"],
        world["shipper"]["headers"],
        world["carrier"]["headers"],
    )
    response = c.post(
        "/api/v1/issues",
        headers=sh,
        json={"audit_item_id": blocked[0]["id"], "responsible_party": "SHIPPER"},
    )
    assert response.status_code == 200, response.text
    path = "/api/v1/issues/" + response.json()["id"]
    assert c.get(path, headers=ca).status_code == 404
    assert c.get("/api/v1/issues", headers=ca).json()["total"] == 0
    assert (
        c.post(
            path + "/actions",
            headers=sh,
            json={"action": "CANCEL", "message": "Duplicidade operacional verificada."},
        ).json()["status"]
        == "CANCELLED"
    )
    run(world, invoice)
    assert (
        c.post(
            "/api/v1/issues",
            headers=sh,
            json={"audit_item_id": blocked[1]["id"], "responsible_party": "SHIPPER"},
        ).status_code
        == 409
    )


def test_resolution_requires_corrected_sources_and_new_explicit_approval(world):
    from decimal import Decimal
    from uuid import UUID

    from sqlalchemy.orm import Session

    from app.models.bid_selection import BidSelection
    from app.models.contract import Contract
    from app.models.cte import Cte

    invoice = submitted_invoice(world, per_ton=True)
    with Session(world["engine"]) as db:
        doc = db.get(Cte, UUID(invoice["ctes"][0]["id"]))
        contract = db.get(Contract, doc.contract_id)
        selection = db.get(BidSelection, contract.bid_selection_id)
        contract.price_per_ton = Decimal("500")
        selection.decision_snapshot = {
            **selection.decision_snapshot,
            "price_per_ton": "500",
        }
        db.commit()
    audit = run(world, invoice).json()
    item = next(i for i in audit["items"] if i["rule"] == "VALUE" and i["blocking"])
    c, sh = world["client"], world["shipper"]["headers"]
    issue = c.post(
        "/api/v1/issues",
        headers=sh,
        json={"audit_item_id": item["id"], "responsible_party": "SHIPPER"},
    ).json()
    assert (
        c.post(
            "/api/v1/issues/" + issue["id"] + "/actions",
            headers=sh,
            json={"action": "RESOLVE", "message": "Revisão comercial registrada."},
        ).status_code
        == 200
    )
    assert not run(world, invoice).json()["can_approve"]
    # Controlled test fixture correction; not an authorized edit of a live contract.
    with Session(world["engine"]) as db:
        contract = db.get(Contract, UUID(item["contract_id"]))
        selection = db.get(BidSelection, contract.bid_selection_id)
        contract.price_per_ton = Decimal("540")
        selection.decision_snapshot = {
            **selection.decision_snapshot,
            "price_per_ton": "540",
        }
        db.commit()
    clean = run(world, invoice).json()
    assert clean["can_approve"]
    assert (
        c.get("/api/v1/invoices/" + invoice["id"], headers=sh).json()["status"]
        == "UNDER_AUDIT"
    )
    assert (
        c.post("/api/v1/audits/" + clean["id"] + "/approve", headers=sh).status_code
        == 200
    )
    assert (
        c.get("/api/v1/invoices/" + invoice["id"], headers=sh).json()["status"]
        == "APPROVED_FOR_PAYMENT"
    )
