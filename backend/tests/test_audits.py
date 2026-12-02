# ruff: noqa: F811
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_invoices import invoice_payload
from test_quotation import world  # noqa: F401

from app.models.bid_selection import BidSelection
from app.models.contract import Contract
from app.models.cte import Cte


def submitted_invoice(world, per_ton=False):
    payload = invoice_payload(world)
    if per_ton:
        with Session(world["engine"]) as db:
            for identifier in payload["cte_ids"]:
                doc = db.get(Cte, UUID(identifier))
                contract = db.get(Contract, doc.contract_id)
                contract.pricing_basis = "PER_TON"
                selection = db.get(BidSelection, contract.bid_selection_id)
                selection.decision_snapshot = {
                    **selection.decision_snapshot,
                    "pricing_basis": "PER_TON",
                    "freight_value": "51840",
                    "price_per_ton": "540",
                }
                doc.freight_value = Decimal("25920.00")
            db.commit()
    c, h = world["client"], world["carrier"]["headers"]
    invoice = c.post("/api/v1/invoices", headers=h, json=payload).json()
    response = c.post(
        "/api/v1/invoices/" + invoice["id"] + "/status",
        headers=h,
        json={"status": "SUBMITTED"},
    )
    assert response.status_code == 200, response.text
    return response.json()


def run(world, invoice, request_id=None):
    return world["client"].post(
        "/api/v1/invoices/" + invoice["id"] + "/audits",
        headers=world["shipper"]["headers"],
        json={"request_id": request_id or str(uuid4())},
    )


def test_audit_undefined_partial_total_blocks_approval_and_preserves_history(world):
    invoice = submitted_invoice(world)
    request_id = str(uuid4())
    response = run(world, invoice, request_id)
    assert response.status_code == 200, response.text
    audit = response.json()
    assert audit["status"] == "DIVERGENT"
    assert audit["expected_value"] is None and audit["difference"] is None
    assert not audit["can_approve"]
    assert any(i["rule"] == "PRICING_BASIS" and i["blocking"] for i in audit["items"])
    assert run(world, invoice, request_id).json()["id"] == audit["id"]
    second = run(world, invoice).json()
    c, h = world["client"], world["shipper"]["headers"]
    assert (
        c.post("/api/v1/audits/" + audit["id"] + "/approve", headers=h).status_code
        == 409
    )
    history = c.get("/api/v1/invoices/" + invoice["id"] + "/audits", headers=h).json()
    assert len(history) == 2 and history[0]["id"] == second["id"]
    assert history[1]["is_latest"] is False
    assert (
        c.get("/api/v1/invoices/" + invoice["id"], headers=h).json()["status"]
        == "DIVERGENT"
    )


def test_audit_per_ton_decimal_comparison_and_explicit_approval(world):
    invoice = submitted_invoice(world, per_ton=True)
    response = run(world, invoice)
    assert response.status_code == 200, response.text
    audit = response.json()
    assert audit["status"] == "UNDER_REVIEW" and audit["can_approve"]
    assert audit["expected_value"] == "51840.00" and audit["difference"] == "0.00"
    c, h = world["client"], world["shipper"]["headers"]
    assert (
        c.get("/api/v1/invoices/" + invoice["id"], headers=h).json()["status"]
        == "UNDER_AUDIT"
    )
    path = "/api/v1/audits/" + audit["id"] + "/approve"
    result = c.post(path, headers=h)
    assert result.status_code == 200, result.text
    assert result.json()["status"] == "APPROVED" and result.json()["approved_at"]
    assert c.post(path, headers=h).status_code == 200
    assert (
        c.get("/api/v1/invoices/" + invoice["id"], headers=h).json()["status"]
        == "APPROVED_FOR_PAYMENT"
    )
    assert run(world, invoice).status_code == 409


def test_audit_isolation_filters_and_stale_evidence(world):
    invoice = submitted_invoice(world, per_ton=True)
    audit = run(world, invoice).json()
    c, h = world["client"], world["shipper"]["headers"]
    path = "/api/v1/audits/" + audit["id"]
    for actor, code in [
        ("carrier", 403),
        ("other_carrier", 403),
        ("other_shipper", 404),
    ]:
        headers = world[actor]["headers"]
        assert c.get(path, headers=headers).status_code == code
        assert c.post(path + "/approve", headers=headers).status_code == code
        assert (
            c.post(
                "/api/v1/invoices/" + invoice["id"] + "/audits",
                headers=headers,
                json={"request_id": str(uuid4())},
            ).status_code
            == code
        )
    assert (
        c.get("/api/v1/audits?status=UNDER_REVIEW&impact_max=0", headers=h).json()[
            "total"
        ]
        == 1
    )
    assert c.get("/api/v1/audits?classification=ROUTE", headers=h).json()["total"] == 0
    assert (
        c.get("/api/v1/audits?impact_min=10&impact_max=1", headers=h).status_code == 422
    )
    assert (
        c.get("/api/v1/audits", headers=world["other_shipper"]["headers"]).json()[
            "total"
        ]
        == 0
    )
    with Session(world["engine"]) as db:
        document = db.get(Cte, UUID(invoice["ctes"][0]["id"]))
        document.imported_data = {**document.imported_data, "origin": ""}
        db.commit()
    assert c.post(path + "/approve", headers=h).status_code == 409
    changed = run(world, invoice).json()
    assert any(i["rule"] == "ROUTE" and i["blocking"] for i in changed["items"])
    assert c.get(path, headers=h).json()["status"] == "UNDER_REVIEW"
    assert c.post(path + "/approve", headers=h).status_code == 409


def test_audit_known_difference_and_missing_unit_never_approve(world):
    invoice = submitted_invoice(world, per_ton=True)
    with Session(world["engine"]) as db:
        doc = db.get(Cte, UUID(invoice["ctes"][0]["id"]))
        contract = db.get(Contract, doc.contract_id)
        contract.price_per_ton = Decimal("500.00")
        selection = db.get(BidSelection, contract.bid_selection_id)
        selection.decision_snapshot = {
            **selection.decision_snapshot,
            "price_per_ton": "500.00",
        }
        db.commit()
    result = run(world, invoice).json()
    assert result["expected_value"] == "48000.00"
    assert result["difference"] == "3840.00"
    assert result["status"] == "DIVERGENT"
    assert not result["can_approve"]
    response = world["client"].get(
        "/api/v1/audits?impact_min=3000", headers=world["shipper"]["headers"]
    )
    assert response.json()["summary"]["financial_impact"] == "3840.00"
    with Session(world["engine"]) as db:
        doc = db.get(Cte, UUID(invoice["ctes"][0]["id"]))
        doc.imported_data = {**doc.imported_data, "unit": ""}
        db.commit()
    result = run(world, invoice).json()
    assert result["expected_value"] is None and result["difference"] is None
    assert any(item["rule"] == "UNIT" and item["blocking"] for item in result["items"])
    listing = (
        world["client"]
        .get("/api/v1/audits", headers=world["shipper"]["headers"])
        .json()
    )
    assert listing["total"] == 1
    assert listing["summary"]["unknown_impact"] == 1


def test_changed_source_with_same_totals_requires_new_audit(world):
    invoice = submitted_invoice(world, per_ton=True)
    audit = run(world, invoice).json()
    assert audit["can_approve"]
    with Session(world["engine"]) as db:
        doc = db.get(Cte, UUID(invoice["ctes"][0]["id"]))
        doc.number = "CORRECTED-DOCUMENT"
        db.commit()
    c, headers = world["client"], world["shipper"]["headers"]
    result = c.post("/api/v1/audits/" + audit["id"] + "/approve", headers=headers)
    assert result.status_code == 409
    assert "evidências mudaram" in result.json()["detail"]
    new_audit = run(world, invoice).json()
    assert new_audit["id"] != audit["id"]
    assert (
        c.post(
            "/api/v1/audits/" + new_audit["id"] + "/approve", headers=headers
        ).status_code
        == 200
    )


def test_route_municipality_is_visible_and_identical_alias_never_unblocks(world):
    """Regression AUD-2026-000003: labels agreed, compared municipality did not."""
    invoice = submitted_invoice(world, per_ton=True)
    with Session(world["engine"]) as db:
        for identifier in invoice["ctes"]:
            doc = db.get(Cte, UUID(identifier["id"]))
            contract = db.get(Contract, doc.contract_id)
            contract.commercial_snapshot = {
                **contract.commercial_snapshot,
                "origin": "ANDALI",
                "destination": "COAGRIL",
                "destination_municipality": "Unaí/MG",
            }
            doc.imported_data = {
                **doc.imported_data,
                "origin": "ANDALI",
                "destination": "COAGRIL",
            }
        db.commit()
    audit = run(world, invoice).json()
    routes = [item for item in audit["items"] if item["rule"] == "ROUTE"]
    assert routes and all(item["blocking"] for item in routes)
    assert all(item["expected_data"] == "ANDALI → Unaí/MG" for item in routes)
    assert all(item["actual_data"] == "ANDALI → COAGRIL" for item in routes)
    assert all("município" in item["resolution_guidance"] for item in routes)
    c, h = world["client"], world["shipper"]["headers"]
    assert (
        c.post("/api/v1/audits/" + audit["id"] + "/approve", headers=h).status_code
        == 409
    )
    # A verified document correction creates a new analysis, never edits history.
    with Session(world["engine"]) as db:
        for identifier in invoice["ctes"]:
            doc = db.get(Cte, UUID(identifier["id"]))
            doc.imported_data = {**doc.imported_data, "destination": "Unai / MG"}
        db.commit()
    corrected = run(world, invoice).json()
    assert corrected["can_approve"]
    assert (
        c.post("/api/v1/audits/" + corrected["id"] + "/approve", headers=h).status_code
        == 200
    )
    old = c.get("/api/v1/audits/" + audit["id"], headers=h).json()
    assert old["status"] == "DIVERGENT"
    assert (
        next(item for item in old["items"] if item["rule"] == "ROUTE")["actual_data"]
        == "ANDALI → COAGRIL"
    )


def test_demo_route_is_identified_without_relaxing_invoice_approval(world):
    invoice = submitted_invoice(world, per_ton=True)
    identifier = UUID(invoice["ctes"][0]["id"])
    with Session(world["engine"]) as db:
        doc = db.get(Cte, identifier)
        contract = db.get(Contract, doc.contract_id)
        contract.commercial_snapshot = {
            **contract.commercial_snapshot,
            "origin": "ANDALI",
            "destination": "COAGRIL",
            "destination_municipality": "Unaí/MG",
        }
        doc.imported_data = {
            **doc.imported_data,
            "origin": "ANDALI",
            "destination": "COAGRIL",
            "document_classification": "DEMONSTRATION_ONLY",
            "fiscal_authorization": False,
        }
        db.commit()
    audit = run(world, invoice).json()
    route = next(
        item
        for item in audit["items"]
        if item["rule"] == "ROUTE" and item["cte_id"] == str(identifier)
    )
    assert route["description"].startswith("Registro de demonstração:")
    assert "registro de demonstração" in route["resolution_guidance"]
    assert route["blocking"] and not audit["can_approve"]
    assert (
        world["client"]
        .post(
            "/api/v1/audits/" + audit["id"] + "/approve",
            headers=world["shipper"]["headers"],
        )
        .status_code
        == 409
    )


def test_remediation_uses_preserved_evidence_and_explicit_uncertainty(world):
    invoice = submitted_invoice(world)
    audit = run(world, invoice).json()
    item = next(i for i in audit["items"] if i["rule"] == "PRICING_BASIS")
    assert item["classification"] == "UNDEFINED_PRICING_BASIS"
    assert item["cte_number"] and item["contract_id"]
    assert "rateio" in item["resolution_guidance"]
    assert "R$" in item["calculation_basis"]
    assert item["difference"] is None
    assert "preço/t" not in item["actual_data"]
    assert "Este CT-e informa" in item["actual_data"]
    before = item["actual_data"]
    with Session(world["engine"]) as db:
        doc = db.get(Cte, UUID(invoice["ctes"][0]["id"]))
        contract = db.get(Contract, doc.contract_id)
        contract.freight_value = Decimal("999999")
        db.commit()
    after = (
        world["client"]
        .get("/api/v1/audits/" + audit["id"], headers=world["shipper"]["headers"])
        .json()
    )
    assert (
        next(i for i in after["items"] if i["id"] == item["id"])["actual_data"]
        == before
    )


def test_invoice_detail_groups_latest_audit_findings(world):
    invoice = submitted_invoice(world)
    audit = run(world, invoice).json()
    c, h = world["client"], world["shipper"]["headers"]
    detail = c.get("/api/v1/invoices/" + invoice["id"], headers=h).json()
    # Partial TOTAL volumes have no contract-defined freight: nothing invented.
    assert detail["expected_total"] is None and detail["divergence"] is None
    summary = detail["audit"]
    assert summary["id"] == audit["id"] and summary["status"] == "DIVERGENT"
    rules = [finding["rule"] for finding in summary["findings"]]
    assert "PRICING_BASIS" in rules and len(rules) == len(set(rules))
    pricing = next(f for f in summary["findings"] if f["rule"] == "PRICING_BASIS")
    assert pricing["title"] and pricing["guidance"]
    assert len(pricing["documents"]) == 2
