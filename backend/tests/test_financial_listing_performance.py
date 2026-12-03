# ruff: noqa: F811
"""Bounded list queries must preserve financial details and tenant isolation."""

from uuid import uuid4

import pytest
from sqlalchemy import event
from test_audits import run
from test_auth import app_db, identity  # noqa: F401
from test_cte_imports import import_document
from test_ctes import active_contract
from test_quotation import world  # noqa: F401


def without_audit(row):
    # Only the invoice detail adds the latest audit summary.
    return {key: value for key, value in row.items() if key != "audit"}


@pytest.mark.parametrize("resource", ["ctes", "invoices", "audits", "issues"])
def test_financial_page_has_bounded_queries_and_matches_details(world, resource):
    client, engine = world["client"], world["engine"]
    for index in range(5):
        contract = active_contract(world)
        documents = [
            import_document(world, contract, str(index * 2 + offset))
            for offset in (1, 2)
        ]
        carrier_headers = world["carrier"]["headers"]
        created = client.post(
            "/api/v1/invoices",
            headers=carrier_headers,
            json={
                "request_id": str(uuid4()),
                "due_date": contract["valid_until"],
                "cte_ids": [document["id"] for document in documents],
            },
        )
        assert created.status_code == 200, created.text
        submitted = client.post(
            f"/api/v1/invoices/{created.json()['id']}/status",
            headers=carrier_headers,
            json={"status": "SUBMITTED"},
        )
        assert submitted.status_code == 200, submitted.text
        invoice = submitted.json()
        audit_response = run(world, invoice)
        assert audit_response.status_code == 200, audit_response.text
        audit = audit_response.json()
        blocking = next(item for item in audit["items"] if item["blocking"])
        response = client.post(
            "/api/v1/issues",
            headers=world["shipper"]["headers"],
            json={"audit_item_id": blocking["id"], "responsible_party": "CARRIER"},
        )
        assert response.status_code == 200, response.text

    if resource == "audits":
        assert run(world, invoice).status_code == 200

    queries = []

    def record(conn, cursor, sql, *args):
        if sql.lstrip().upper().startswith("SELECT"):
            queries.append(sql)

    event.listen(engine, "before_cursor_execute", record)
    try:
        single = client.get(
            f"/api/v1/{resource}?page_size=1", headers=world["shipper"]["headers"]
        )
        assert single.status_code == 200, single.text
        single_count = len(queries)
        queries.clear()
        page = client.get(
            f"/api/v1/{resource}?page_size=20", headers=world["shipper"]["headers"]
        )
        assert page.status_code == 200, page.text
        page_count = len(queries)
    finally:
        event.remove(engine, "before_cursor_execute", record)

    assert page_count <= single_count + 1, (single_count, page_count)
    assert page_count <= 12, page_count
    assert page.json()["total"] == (10 if resource == "ctes" else 5)
    if resource == "audits":
        assert audit["id"] not in {row["id"] for row in page.json()["items"]}
        historical = client.get(
            f"/api/v1/audits/{audit['id']}", headers=world["shipper"]["headers"]
        )
        assert historical.status_code == 200
        assert not historical.json()["is_latest"]
    for row in page.json()["items"]:
        detail = client.get(
            f"/api/v1/{resource}/{row['id']}", headers=world["shipper"]["headers"]
        )
        assert detail.status_code == 200
        # The detail may add context (audit summary, contract terms); every
        # field of the listing row must still match it.
        shown = without_audit(detail.json())
        assert {key: shown.get(key) for key in without_audit(row)} == without_audit(row)
        if resource == "audits":
            assert row["is_latest"] and not row["can_approve"]
    assert (
        client.get(
            f"/api/v1/{resource}", headers=world["other_shipper"]["headers"]
        ).json()["total"]
        == 0
    )
    if resource != "audits":
        carrier = client.get(f"/api/v1/{resource}", headers=world["carrier"]["headers"])
        assert carrier.status_code == 200
        for row in carrier.json()["items"]:
            detail = client.get(
                f"/api/v1/{resource}/{row['id']}", headers=world["carrier"]["headers"]
            )
            # The detail may add context (audit summary, contract terms); every
        # field of the listing row must still match it.
        shown = without_audit(detail.json())
        assert {key: shown.get(key) for key in without_audit(row)} == without_audit(row)
        assert (
            client.get(
                f"/api/v1/{resource}", headers=world["other_carrier"]["headers"]
            ).json()["total"]
            == 0
        )
