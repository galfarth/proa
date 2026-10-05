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
