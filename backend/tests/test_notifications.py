# ruff: noqa: F811
"""Each profile is told about the other side's events, never another tenant's."""

from test_auth import app_db, identity  # noqa: F401
from test_listing_sort import operation  # noqa: F401
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401


def feed(world, actor, context=None):
    scope = world[context or actor]
    return world["client"].get(
        "/api/v1/notifications",
        headers=world[actor]["headers"],
        params={key: scope[key] for key in ["company_id", "branch_id"]},
    )


def kinds(world, actor):
    response = feed(world, actor)
    assert response.status_code == 200, response.text
    return {row["kind"] for row in response.json()}


def test_quotation_events_reach_the_other_side(world):
    client = world["client"]
    demand, bid = setup_bid(world)
    assert kinds(world, "carrier") == {"OPPORTUNITY"}
    assert kinds(world, "shipper") == set()

    proposal = client.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=world["carrier"]["headers"],
        json=proposal_payload(world),
    ).json()
    received = feed(world, "shipper").json()
    assert [(row["kind"], row["target_id"], row["amount"]) for row in received] == [
        ("PROPOSAL_RECEIVED", demand["id"], "51840.00")
    ]

    selected = client.post(
        f"/api/v1/proposals/{proposal['id']}/select",
        headers=world["shipper"]["headers"],
        json={"bid_id": bid["id"], "justification": "Menor preço"},
    )
    assert selected.status_code in {200, 201}, selected.text
    assert kinds(world, "carrier") == {"PROPOSAL_SELECTED"}


def test_financial_events_and_tenant_isolation(operation):
    assert {
        "PROPOSAL_RECEIVED",
        "INVOICE_RECEIVED",
        "AUDIT_DIVERGENT",
    } <= kinds(operation, "shipper")
    assert {"CONTRACT_CREATED", "INVOICE_DIVERGENT", "ISSUE_OPENED"} <= kinds(
        operation, "carrier"
    )
    assert feed(operation, "other_shipper").json() == []
    # A competitor only learns about the outcome of its own proposals.
    assert kinds(operation, "other_carrier") <= {"PROPOSAL_NOT_SELECTED"}
    assert feed(operation, "carrier", "shipper").status_code == 403
