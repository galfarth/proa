# ruff: noqa: F811
from uuid import uuid4

from test_audits import run, submitted_invoice
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401


def test_return_requires_shipper_reason_and_divergent_preserves_evidence(world):
    c = world["client"]
    invoice = submitted_invoice(world)
    base = "/api/v1/invoices/" + invoice["id"]
    sh, ca = world["shipper"]["headers"], world["carrier"]["headers"]
    payload = {"reason": "Regularizar documentos da cobrança"}
    assert (
        c.post(base + "/return-for-correction", headers=sh, json=payload).status_code
        == 409
    )
    audit = run(world, invoice).json()
    assert audit["status"] == "DIVERGENT"
    assert (
        c.post(base + "/return-for-correction", headers=ca, json=payload).status_code
        == 403
    )
    assert (
        c.post(
            base + "/return-for-correction",
            headers=world["other_shipper"]["headers"],
            json=payload,
        ).status_code
        == 404
    )
    assert (
        c.post(
            base + "/return-for-correction", headers=sh, json={"reason": " "}
        ).status_code
        == 422
    )
    returned = c.post(base + "/return-for-correction", headers=sh, json=payload)
    assert returned.status_code == 200, returned.text
    assert returned.json()["status"] == "DRAFT"
    assert returned.json()["submitted_at"] == invoice["submitted_at"]
    assert (
        c.post(base + "/return-for-correction", headers=sh, json=payload).status_code
        == 409
    )
    history = c.get(base + "/corrections", headers=ca).json()
    assert len(history) == 1 and history[0]["snapshot"]["total_value"] == "52000.00"
    assert (
        c.get(
            base + "/corrections", headers=world["other_carrier"]["headers"]
        ).status_code
        == 404
    )
    assert (
        c.post(base + "/status", headers=ca, json={"status": "CANCELLED"}).status_code
        == 409
    )
    changed = c.patch(
        base,
        headers=ca,
        json={
            "request_id": str(uuid4()),
            "due_date": invoice["due_date"],
            "cte_ids": [invoice["ctes"][0]["id"]],
        },
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["total_value"] == "26000.00"
    assert c.get(base, headers=sh).status_code == 200
    assert (
        c.get(base + "/corrections", headers=sh).json()[0]["snapshot"]
        == history[0]["snapshot"]
    )
    assert (
        c.post(base + "/status", headers=ca, json={"status": "SUBMITTED"}).status_code
        == 200
    )
    assert (
        c.get(base + "/corrections", headers=ca).json()[0]["resubmitted_at"] is not None
    )
    assert (
        c.get("/api/v1/audits/" + audit["id"], headers=sh).json()["charged_value"]
        == audit["charged_value"]
    )


def test_resubmission_without_financial_correction_still_blocks_approval(world):
    """Returning/resubmitting must never erase a financial audit blocker."""
    c = world["client"]
    sh, ca = world["shipper"]["headers"], world["carrier"]["headers"]
    invoice = submitted_invoice(world)
    base = "/api/v1/invoices/" + invoice["id"]
    original = run(world, invoice).json()
    assert original["status"] == "DIVERGENT"
    returned = c.post(
        base + "/return-for-correction",
        headers=sh,
        json={"reason": "Documentos precisam de regularização verificável"},
    )
    assert returned.status_code == 200
    assert (
        c.post(base + "/status", headers=ca, json={"status": "SUBMITTED"}).status_code
        == 200
    )
    reviewed = run(world, invoice).json()
    assert reviewed["id"] != original["id"]
    assert reviewed["status"] == "DIVERGENT"
    assert not reviewed["can_approve"]
    assert (
        c.post("/api/v1/audits/" + reviewed["id"] + "/approve", headers=sh).status_code
        == 409
    )
    history = c.get(base + "/corrections", headers=sh).json()
    assert history[0]["resubmitted_at"] is not None
    assert history[0]["snapshot"]["total_value"] == invoice["total_value"]
    preserved = c.get("/api/v1/audits/" + original["id"], headers=sh).json()
    assert preserved["status"] == "DIVERGENT"
    assert preserved["charged_value"] == original["charged_value"]


def test_xml_substitution_regularizes_invoice_without_rewriting_evidence(world):
    from uuid import UUID

    from sqlalchemy.orm import Session
    from test_cte_imports import setup_tax_ids, xml_fixture
    from test_ctes import active_contract

    from app.importing.cte_xml import parse_cte
    from app.models.bid_selection import BidSelection
    from app.models.contract import Contract

    c = world["client"]
    sh, ca = world["shipper"]["headers"], world["carrier"]["headers"]
    contract = active_contract(world)
    setup_tax_ids(world)
    # Configure the accepted commercial terms before any document is imported.
    with Session(world["engine"]) as db:
        row = db.get(Contract, UUID(contract["id"]))
        row.pricing_basis = "PER_TON"
        row.price_per_ton = 540
        selection = db.get(BidSelection, row.bid_selection_id)
        selection.decision_snapshot = {
            **selection.decision_snapshot,
            "pricing_basis": "PER_TON",
            "price_per_ton": "540",
            "freight_value": "51840",
        }
        db.commit()

    def upload(xml, number):
        result = c.post(
            "/api/v1/cte-imports",
            headers=ca,
            json={
                "company_id": world["carrier"]["company_id"],
                "branch_id": world["carrier"]["branch_id"],
                "files": [{"filename": number + ".xml", "xml": xml}],
            },
        )
        assert result.status_code == 200, result.text
        document = result.json()[0]
        assert document["status"] == "IMPORTED", document
        return document["cte_id"]

    bad_xml = xml_fixture("9901", contract["valid_from"])
    bad = upload(bad_xml, "9901")
    good = upload(
        xml_fixture("9902", contract["valid_from"]).replace("26000.00", "25920.00"),
        "9902",
    )
    payload = {
        "request_id": str(uuid4()),
        "due_date": contract["valid_until"],
        "cte_ids": [bad, good],
    }
    response = c.post("/api/v1/invoices", headers=ca, json=payload)
    assert response.status_code == 200, response.text
    invoice = response.json()
    base = "/api/v1/invoices/" + invoice["id"]
    assert (
        c.post(base + "/status", headers=ca, json={"status": "SUBMITTED"}).status_code
        == 200
    )
    original = run(world, invoice).json()
    assert original["difference"] == "80.00"
    assert (
        c.post(
            base + "/return-for-correction",
            headers=sh,
            json={"reason": "Substituir XML com frete divergente em R$ 80,00"},
        ).status_code
        == 200
    )
    assert (
        c.patch(base, headers=ca, json={**payload, "cte_ids": [good]}).status_code
        == 200
    )
    replacement_xml = (
        xml_fixture("9903", contract["valid_from"])
        .replace("26000.00", "25920.00")
        .replace("<tpCTe>0", "<tpCTe>3")
        .replace(
            "</infCteNorm>",
            "<infCteSub><chCte>"
            + parse_cte(bad_xml)["access_key"]
            + "</chCte></infCteSub></infCteNorm>",
        )
    )
    replacement = upload(replacement_xml, "9903")
    corrected = c.patch(
        base, headers=ca, json={**payload, "cte_ids": [good, replacement]}
    )
    assert corrected.status_code == 200, corrected.text
    assert corrected.json()["total_value"] == "51840.00"
    assert (
        c.post(base + "/status", headers=ca, json={"status": "SUBMITTED"}).status_code
        == 200
    )
    final = run(world, invoice).json()
    assert final["difference"] == "0.00" and final["can_approve"]
    assert (
        c.post("/api/v1/audits/" + final["id"] + "/approve", headers=sh).status_code
        == 200
    )
    old_document = c.get("/api/v1/ctes/" + bad, headers=ca).json()
    assert old_document["status"] == "SUBSTITUTED"
    assert old_document["freight_value"] == "26000.00"
    assert (
        c.get("/api/v1/audits/" + original["id"], headers=sh).json()["difference"]
        == "80.00"
    )
    assert (
        c.get(base + "/corrections", headers=sh).json()[0]["snapshot"]["total_value"]
        == "51920.00"
    )
    assert c.get(base, headers=sh).json()["status"] == "APPROVED_FOR_PAYMENT"
