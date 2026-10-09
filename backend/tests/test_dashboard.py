# ruff: noqa: F811
from test_auth import app_db, identity  # noqa: F401
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401


def test_dashboard_context_isolation_and_actual_counts(world):
    c = world["client"]
    _, bid = setup_bid(world)
    sh, ca = world["shipper"], world["carrier"]
    result = c.post(
        f"/api/v1/opportunities/{bid['id']}/proposals",
        headers=ca["headers"],
        json=proposal_payload(world),
    )
    assert result.status_code == 201

    def summary(actor, context=None):
        scope = context or actor
        return c.get(
            "/api/v1/dashboard/summary",
            headers=actor["headers"],
            params={k: scope[k] for k in ["company_id", "branch_id"]},
        )

    response = summary(sh)
    assert response.status_code == 200, response.text
    assert response.json()["active_bids"] == 1
    assert response.json()["received_proposals"] == 1
    assert response.json()["value_in_divergent_invoices"] == "0.00"
    assert summary(ca).json()["proposals"] == 1
    assert summary(ca).json()["opportunities"] == 1
    assert "received_proposals" not in summary(ca).json()
    assert summary(world["other_shipper"]).json()["received_proposals"] == 0
    assert summary(world["other_carrier"]).json()["proposals"] == 0
    assert summary(ca, sh).status_code == 403
    assert summary(sh, ca).status_code == 403
