# ruff: noqa: F811
from uuid import uuid4

from test_auth import app_db, identity  # noqa: F401
from test_cte_imports import import_document
from test_ctes import active_contract
from test_quotation import world  # noqa: F401


def invoice_payload(world):
    contract = active_contract(world)
    docs = [import_document(world, contract, str(i)) for i in (1, 2)]
    return dict(
        request_id=str(uuid4()),
        due_date=contract["valid_until"],
        cte_ids=[r["id"] for r in docs],
    )


def test_carrier_billing_authority_and_lifecycle(world):
    payload = invoice_payload(world)
    c = world["client"]
    carrier = world["carrier"]["headers"]
    shipper = world["shipper"]["headers"]
    assert c.post("/api/v1/invoices", headers=shipper, json=payload).status_code == 403
    assert (
        c.post(
            "/api/v1/invoices", headers=world["other_carrier"]["headers"], json=payload
        ).status_code
        == 404
    )
    assert (
        c.post(
            "/api/v1/invoices", headers=carrier, json={**payload, "total_value": "1"}
        ).status_code
        == 422
    )
    result = c.post("/api/v1/invoices", headers=carrier, json=payload)
    assert result.status_code == 200, result.text
    row = result.json()
    path = "/api/v1/invoices/" + row["id"]
    assert row["total_value"] == "52000.00" and row["difference"] == "0.00"
    assert row["invoice_number"].startswith("FAT-")
    assert (
        c.post("/api/v1/invoices", headers=carrier, json=payload).json()["id"]
        == row["id"]
    )
    assert (
        c.post(
            "/api/v1/invoices",
            headers=carrier,
            json={**payload, "request_id": str(uuid4())},
        ).status_code
        == 409
    )
    assert c.get(path, headers=shipper).status_code == 404
    edit = {**payload, "cte_ids": payload["cte_ids"][:1]}
    assert c.patch(path, headers=carrier, json=edit).json()["total_value"] == "26000.00"
    assert (
        c.patch(path, headers=carrier, json=payload).json()["total_value"] == "52000.00"
    )
    assert (
        c.post(
            path + "/status", headers=shipper, json={"status": "SUBMITTED"}
        ).status_code
        == 403
    )
    assert c.post(
        path + "/status", headers=carrier, json={"status": "SUBMITTED"}
    ).json()["submitted_at"]
    assert (
        c.post(
            path + "/status", headers=carrier, json={"status": "SUBMITTED"}
        ).status_code
        == 200
    )
    assert c.patch(path, headers=carrier, json=edit).status_code == 409
    assert c.get(path, headers=shipper).json()["cte_count"] == 2
    assert c.get(path, headers=world["other_shipper"]["headers"]).status_code == 404
    assert c.get(path, headers=world["other_carrier"]["headers"]).status_code == 404


def test_cancel_draft_preserves_history_and_releases_documents(world):
    payload = invoice_payload(world)
    c, h = world["client"], world["carrier"]["headers"]
    row = c.post("/api/v1/invoices", headers=h, json=payload).json()
    path = "/api/v1/invoices/" + row["id"]
    assert (
        c.post(path + "/status", headers=h, json={"status": "CANCELLED"}).status_code
        == 200
    )
    assert c.get(path, headers=h).json()["cte_count"] == 2
    assert c.get("/api/v1/ctes?unbilled=true", headers=h).json()["total"] == 2
    assert (
        c.post(
            "/api/v1/invoices", headers=h, json={**payload, "request_id": str(uuid4())}
        ).status_code
        == 200
    )


def test_cancelled_or_substituted_document_cannot_be_billed(world):
    from uuid import UUID

    from sqlalchemy.orm import Session

    from app.models.cte import Cte

    payload = invoice_payload(world)
    for status in ["CANCELLED", "SUBSTITUTED"]:
        with Session(world["engine"]) as db:
            db.get(Cte, UUID(payload["cte_ids"][0])).status = status
            db.commit()
        result = world["client"].post(
            "/api/v1/invoices", headers=world["carrier"]["headers"], json=payload
        )
        assert result.status_code == 409


def test_cte_detail_shows_contract_terms_and_billing_invoice(world):
    from test_audits import submitted_invoice

    invoice = submitted_invoice(world)
    c = world["client"]
    cte_id = invoice["documents"][0]["id"] if invoice.get("documents") else None
    if cte_id is None:
        listing = c.get("/api/v1/ctes", headers=world["shipper"]["headers"]).json()
        cte_id = listing["items"][0]["id"]
    for role in ["shipper", "carrier"]:
        r = c.get(f"/api/v1/ctes/{cte_id}", headers=world[role]["headers"])
        assert r.status_code == 200, r.text
        detail = r.json()
        assert detail["invoice"]["invoice_number"] == invoice["invoice_number"]
        assert detail["invoice"]["status"] == "SUBMITTED"
        assert detail["contract_terms"]["product"]
        # The same expected freight as on the invoice, undefined included.
        billed = c.get(
            f"/api/v1/invoices/{invoice['id']}", headers=world[role]["headers"]
        ).json()["ctes"]
        expected = {row["id"]: row["expected_value"] for row in billed}
        assert detail["expected_value"] == expected[cte_id]
        assert detail["contract_status"]
        # Two CT-es of the contract are registered in invoice_payload.
        assert float(detail["documented_volume"]) >= float(detail["volume"])
    other = c.get(f"/api/v1/ctes/{cte_id}", headers=world["other_shipper"]["headers"])
    assert other.status_code == 404


def test_carrier_directory_reports_relationship_with_the_branch(world):
    from test_audits import submitted_invoice

    submitted_invoice(world)
    c, shipper = world["client"], world["shipper"]
    scope = f"company_id={shipper['company_id']}&branch_id={shipper['branch_id']}"
    page = c.get(
        f"/api/v1/carriers?{scope}&history_only=true", headers=shipper["headers"]
    )
    assert page.status_code == 200, page.text
    items = {i["id"]: i for i in page.json()["items"]}
    assert world["carrier"]["company_id"] in items
    assert all(
        i["relationship"]["proposals"] or i["relationship"]["contracts"]
        for i in items.values()
    )
    carrier = items[world["carrier"]["company_id"]]
    history = carrier["relationship"]
    assert history["contracts"] == 1 and history["ctes"] == 2
    assert history["invoices"] == 1 and history["last_operation"]
    detail = c.get(
        f"/api/v1/carriers/{carrier['id']}?{scope}", headers=shipper["headers"]
    ).json()
    assert detail["relationship"] == history
    # Another shipper sees the same carrier without this branch's history.
    other = world["other_shipper"]
    other_scope = f"company_id={other['company_id']}&branch_id={other['branch_id']}"
    alone = c.get(
        f"/api/v1/carriers/{carrier['id']}?{other_scope}", headers=other["headers"]
    ).json()
    assert alone["relationship"]["contracts"] == 0
    assert alone["relationship"]["proposals"] == 0
