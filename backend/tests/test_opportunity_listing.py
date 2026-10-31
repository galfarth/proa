"""An invited carrier's page must not grow one database round trip per row."""

from sqlalchemy import event
from test_auth import app_db, identity  # noqa: F401
from test_quotation import proposal_payload, setup_bid, world  # noqa: F401


def test_opportunity_page_batches_queries_and_preserves_detail_and_privacy(world):  # noqa: F811
    client, engine = world["client"], world["engine"]
    bids = []
    for _ in range(8):
        _, bid = setup_bid(world)
        bids.append(bid)
        response = client.post(
            f"/api/v1/opportunities/{bid['id']}/proposals",
            headers=world["carrier"]["headers"],
            json=proposal_payload(world),
        )
        assert response.status_code == 201, response.text
    queries = []

    def record(conn, cursor, sql, *args):
        if sql.lstrip().upper().startswith("SELECT"):
            queries.append(sql)

    event.listen(engine, "before_cursor_execute", record)
    try:
        single = client.get(
            "/api/v1/opportunities?page_size=1", headers=world["carrier"]["headers"]
        )
        assert single.status_code == 200, single.text
        single_count = len(queries)
        queries.clear()
        page = client.get(
            "/api/v1/opportunities?page_size=20", headers=world["carrier"]["headers"]
        )
        assert page.status_code == 200, page.text
        page_count = len(queries)
    finally:
        event.remove(engine, "before_cursor_execute", record)
    assert page_count <= single_count + 1, (single_count, page_count)
    assert page_count <= 18, page_count
    assert page.json()["total"] == 8
    assert page.json()["counts"] == {"OPEN": 8}
    assert len(page.json()["items"]) == 8
    for row in page.json()["items"]:
        detail = client.get(
            f"/api/v1/opportunities/{row['id']}", headers=world["carrier"]["headers"]
        )
        assert row == detail.json()
        assert all(
            p["carrier_company_id"] == world["carrier"]["company_id"]
            for p in row["my_proposals"]
        )
    for private in ["commercial_notes", "operational_notes", "target_value", "PRIVATE"]:
        assert private not in page.text
    other = client.get(
        "/api/v1/opportunities", headers=world["other_carrier"]["headers"]
    )
    assert other.status_code == 200 and other.json()["total"] == 0
