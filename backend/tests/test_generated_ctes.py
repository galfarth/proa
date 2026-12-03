# ruff: noqa: F811
"""Contract activation records the operational (non-fiscal) CT-e."""

from decimal import Decimal
from types import SimpleNamespace
from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from test_audits import run
from test_auth import app_db, identity  # noqa: F401
from test_contracts import make_contract
from test_cte_imports import import_document
from test_quotation import world  # noqa: F401

from app.models.contract import Contract
from app.models.quotation import Demand
from app.services.generated_ctes import piece_freight, split_volume


def activate(world, capacity=None):
    contract, _ = make_contract(world)
    if capacity:
        with Session(world["engine"]) as db:
            row = db.get(Contract, UUID(contract["id"]))
            db.get(Demand, row.demand_id).minimum_vehicle_capacity_t = capacity
            db.commit()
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


def test_one_cte_per_vehicle_with_the_remainder_last(world):
    contract = activate(world, Decimal("30"))
    assert contract["status"] == "COMPLETED"
    ctes = sorted(listed(world), key=lambda row: row["number"])
    assert [row["volume"] for row in ctes] == ["30.000", "30.000", "30.000", "6.000"]
    total = sum(Decimal(row["freight_value"]) for row in ctes)
    assert total == Decimal(contract["freight_value"])
    detail = (
        world["client"]
        .get(f"/api/v1/ctes/{ctes[-1]['id']}", headers=world["shipper"]["headers"])
        .json()
    )
    assert detail["documented_volume"] == contract["contracted_volume"]
    assert detail["vehicle"] == {
        "index": 4,
        "count": 4,
        "capacity_t": "30.000",
        "capacity_source": "capacidade mínima por veículo exigida na demanda",
    }

    # An invoice with part of the vehicles passes the audit.
    c, h = world["client"], world["carrier"]["headers"]
    invoice = c.post(
        "/api/v1/invoices",
        headers=h,
        json={
            "request_id": str(uuid4()),
            "due_date": contract["valid_until"],
            "cte_ids": [ctes[0]["id"], ctes[3]["id"]],
        },
    ).json()
    submitted = c.post(
        f"/api/v1/invoices/{invoice['id']}/status",
        headers=h,
        json={"status": "SUBMITTED"},
    ).json()
    audit = run(world, submitted).json()
    assert [i["rule"] for i in audit["items"] if i["blocking"]] == []


def test_fiscal_xml_supersedes_only_the_vehicles_it_needs(world):
    contract = activate(world, Decimal("30"))
    document = import_document(world, contract)  # 48 t
    remaining = {row["id"]: row["volume"] for row in listed(world)}
    assert remaining.pop(document["id"]) == "48.000"
    assert sorted(remaining.values()) == ["30.000", "6.000"]


def test_cancelling_contract_cancels_every_unbilled_vehicle(world):
    contract = activate(world, Decimal("30"))
    result = world["client"].post(
        f"/api/v1/contracts/{contract['id']}/cancel",
        headers=world["shipper"]["headers"],
        json={"reason": "Operação desistida"},
    )
    assert result.status_code == 200, result.text
    assert listed(world) == []


def test_split_and_prorated_freight_add_up_exactly():
    assert split_volume(Decimal("500"), Decimal("27")) == [Decimal("27")] * 18 + [
        Decimal("14")
    ]
    assert split_volume(Decimal("20"), Decimal("27")) == [Decimal("20")]
    assert split_volume(Decimal("54"), Decimal("27")) == [Decimal("27")] * 2
    total = SimpleNamespace(
        pricing_basis="TOTAL",
        price_per_ton=None,
        freight_value=Decimal("1000.00"),
        contracted_volume=Decimal("100"),
    )
    pieces = split_volume(Decimal("100"), Decimal("30"))
    values = [
        piece_freight(total, v, i, len(pieces), Decimal("30"))
        for i, v in enumerate(pieces, start=1)
    ]
    assert values == [Decimal("300.00")] * 3 + [Decimal("100.00")]
    odd = SimpleNamespace(**{**vars(total), "freight_value": Decimal("1000.01")})
    values = [
        piece_freight(odd, v, i, len(pieces), Decimal("30"))
        for i, v in enumerate(pieces, start=1)
    ]
    assert sum(values) == Decimal("1000.01")
