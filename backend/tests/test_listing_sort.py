# ruff: noqa: F811
"""Every column offered by a table header must be sortable over all pages."""

from decimal import Decimal
from uuid import uuid4

import pytest
from test_administration import admin
from test_audits import run
from test_auth import app_db, identity  # noqa: F401
from test_cte_imports import import_document
from test_ctes import active_contract
from test_quotation import world  # noqa: F401

COLUMNS = {
    "demands": "code route volume status proposals created",
    "opportunities": "code route volume status deadline loading company created",
    "me/proposals": "code route volume status value created",
    "contracts": "code company route volume balance validity status",
    "ctes": "code company contract volume value status",
    "invoices": "code company ctes value divergence due status",
    "audits": "code carrier value difference responsible created status",
    "issues": "code category responsible due severity status",
    "carriers": "name location coverage relationship",
    "prospecting": "carrier evidence capacity",
    "products": "code name status",
}
CARRIER_ONLY = {"opportunities", "me/proposals"}


@pytest.fixture
def operation(world):
    client = world["client"]
    for index in range(3):
        contract = active_contract(world)
        documents = [
            import_document(world, contract, f"{index}{offset}") for offset in (1, 2)
        ]
        headers = world["carrier"]["headers"]
        invoice = client.post(
            "/api/v1/invoices",
            headers=headers,
            json={
                "request_id": str(uuid4()),
                "due_date": contract["valid_until"],
                "cte_ids": [row["id"] for row in documents[: 1 + index % 2]],
            },
        ).json()
        submitted = client.post(
            f"/api/v1/invoices/{invoice['id']}/status",
            headers=headers,
            json={"status": "SUBMITTED"},
        )
        assert submitted.status_code == 200, submitted.text
        audit = run(world, submitted.json()).json()
        blocking = next(item for item in audit["items"] if item["blocking"])
        issue = client.post(
            "/api/v1/issues",
            headers=world["shipper"]["headers"],
            json={"audit_item_id": blocking["id"], "responsible_party": "CARRIER"},
        )
        assert issue.status_code == 200, issue.text
    return world


def listing(world, resource, sort="", **params):
    owner = world["carrier" if resource in CARRIER_ONLY else "shipper"]
    if resource in {"carriers", "prospecting", "products"}:
        params["company_id"] = owner["company_id"]
    if resource in {"carriers", "prospecting"}:
        params["branch_id"] = owner["branch_id"]
    return world["client"].get(
        f"/api/v1/{resource}",
        headers=owner["headers"],
        params={"sort": sort, **params},
    )


def test_every_column_sorts_both_ways_without_losing_rows(operation):
    for resource, columns in COLUMNS.items():
        usual = listing(operation, resource)
        assert usual.status_code == 200, (resource, usual.text)
        for column in columns.split():
            for sort in (column, f"-{column}"):
                response = listing(operation, resource, sort)
                assert response.status_code == 200, (resource, sort, response.text)
                assert response.json()["total"] == usual.json()["total"]
                assert len(response.json()["items"]) == len(usual.json()["items"])
        assert listing(operation, resource, "unknown").status_code == 422, resource


def test_order_spans_pages_and_covers_derived_columns(operation):
    codes = [
        listing(operation, "contracts", "-code", page=page, page_size=1).json()[
            "items"
        ][0]["contract_number"]
        for page in (1, 2, 3)
    ]
    assert codes == sorted(codes, reverse=True)
    assert len(set(codes)) == 3

    counts = [
        row["cte_count"]
        for row in listing(operation, "invoices", "ctes").json()["items"]
    ]
    assert counts == [1, 1, 2]
    values = [
        Decimal(row["total_value"])
        for row in listing(operation, "invoices", "-value").json()["items"]
    ]
    assert values == sorted(values, reverse=True)


def test_administration_lists_sort_by_any_column(world, identity):
    _, headers = admin(world, identity)
    for resource, columns in {
        "users": "name email profile status",
        "companies": "name type tax_id status",
        "logs": "created event resource summary",
        "invitations": "name email status",
    }.items():
        for column in columns.split():
            for sort in (column, f"-{column}"):
                response = world["client"].get(
                    f"/api/v1/admin/{resource}", headers=headers, params={"sort": sort}
                )
                assert response.status_code == 200, (resource, sort, response.text)
    names = [
        row["display_name"]
        for row in world["client"]
        .get("/api/v1/admin/users?sort=-name", headers=headers)
        .json()["items"]
    ]
    assert names == sorted(names, reverse=True)
