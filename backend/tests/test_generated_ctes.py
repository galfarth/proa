# ruff: noqa: F811
"""Contract activation records the operational (non-fiscal) CT-e."""

from uuid import uuid4

from test_audits import run
from test_auth import app_db, identity  # noqa: F401
from test_contracts import make_contract
from test_cte_imports import import_document
from test_quotation import world  # noqa: F401


def activate(world):
    contract, _ = make_contract(world)
    result = world["client"].post(
        f"/api/v1/contracts/{contract['id']}/activate",
        headers=world["shipper"]["headers"],
    )
    assert result.status_code == 200, result.text
    return result.json()


def listed(world, actor="shipper"):
    return (
        world["client"]
        .get("/api/v1/ctes", headers=world[actor]["headers"])
        .json()["items"]
    )


def test_activation_generates_cte_matching_the_contract(world):
    contract = activate(world)
    assert contract["status"] == "COMPLETED"
    assert contract["remaining_volume"] == "0.000"
    for actor in ("shipper", "carrier"):
        (cte,) = listed(world, actor)
        assert cte["document_source"] == "PROA_GENERATED"
        assert cte["contract_id"] == contract["id"] and cte["access_key"] is None
        assert cte["number"].startswith("CTE-") and cte["series"] == "PROA"
        assert cte["volume"] == contract["contracted_volume"]
        assert cte["freight_value"] == contract["freight_value"]
        assert contract["valid_from"] <= cte["issue_date"] <= contract["valid_until"]
    for actor in ("other_shipper", "other_carrier"):
        assert listed(world, actor) == []
    # Retried activation neither fails nor generates a second document.
    again = world["client"].post(
        f"/api/v1/contracts/{contract['id']}/activate",
        headers=world["shipper"]["headers"],
    )
    assert again.json()["status"] == "COMPLETED" and len(listed(world)) == 1


def test_invoice_of_generated_cte_passes_audit(world):
    contract = activate(world)
    (cte,) = listed(world, "carrier")
    c, h = world["client"], world["carrier"]["headers"]
    invoice = c.post(
        "/api/v1/invoices",
        headers=h,
        json={
            "request_id": str(uuid4()),
            "due_date": contract["valid_until"],
            "cte_ids": [cte["id"]],
        },
    )
    assert invoice.status_code == 200, invoice.text
    submitted = c.post(
        f"/api/v1/invoices/{invoice.json()['id']}/status",
        headers=h,
        json={"status": "SUBMITTED"},
    )
    assert submitted.status_code == 200, submitted.text
    audit = run(world, submitted.json())
    assert audit.status_code == 200, audit.text
    failed = [item["rule"] for item in audit.json()["items"] if item["blocking"]]
    assert failed == []


def test_fiscal_xml_supersedes_unbilled_generated_cte(world):
    contract = activate(world)
    document = import_document(world, contract)
    assert document["document_source"] == "XML"
    (only,) = listed(world)
    assert only["id"] == document["id"]


def test_cancelling_contract_cancels_unbilled_generated_cte(world):
    contract = activate(world)
    result = world["client"].post(
        f"/api/v1/contracts/{contract['id']}/cancel",
        headers=world["shipper"]["headers"],
        json={"reason": "Operação desistida"},
    )
    assert result.status_code == 200, result.text
    assert result.json()["status"] == "CANCELLED"
    assert listed(world) == []


def test_invoice_detail_reports_expected_values_and_latest_audit(world):
    contract = activate(world)
    (cte,) = listed(world, "carrier")
    c, h = world["client"], world["carrier"]["headers"]
    created = c.post(
        "/api/v1/invoices",
        headers=h,
        json={
            "request_id": str(uuid4()),
            "due_date": contract["valid_until"],
            "cte_ids": [cte["id"]],
        },
    ).json()
    detail = c.get(f"/api/v1/invoices/{created['id']}", headers=h).json()
    assert detail["expected_total"] == contract["freight_value"]
    assert detail["divergence"] == "0.00" and detail["audit"] is None
    assert detail["ctes"][0]["expected_value"] == contract["freight_value"]
    c.post(
        f"/api/v1/invoices/{created['id']}/status",
        headers=h,
        json={"status": "SUBMITTED"},
    )
    audit = run(world, created).json()
    sh = world["shipper"]["headers"]
    summary = c.get(f"/api/v1/invoices/{created['id']}", headers=sh).json()["audit"]
    assert summary["id"] == audit["id"] and summary["findings"] == []
