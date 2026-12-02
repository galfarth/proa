# ruff: noqa: F811
"""Route history and frozen backtest served from the bundled monthly model."""

import time

import pandas as pd
from test_auth import app_db, identity, insert_profile  # noqa: F401

from app.ml.market import history
from app.ml.market.service import load
from app.models.user_profile import ProfileType

PATH = "/api/v1/intelligence/market-estimates/history"


def test_history_routes_and_route_detail_come_from_the_serving_artifact():
    card, model_path = load()
    listing = history.routes()
    assert listing["reference_month"] == card["reference_month"]
    assert listing["test_months"] == card["partitions"]["test"]["months"]
    assert sum(r["covered"] for r in listing["routes"]) == len(card["covered_routes"])
    # Covered routes first, so the page opens on a route that has an estimate.
    assert listing["routes"][0]["covered"]

    route_id = card["covered_routes"][0]["route_id"]
    started = time.perf_counter()
    detail = history.route_history(route_id)
    assert time.perf_counter() - started < 2
    assert detail["covered"] and detail["route"]["route_id"] == route_id
    months = [p["month"] for p in detail["series"]]
    assert months == sorted(months) and months[-1] == detail["stats"]["last_month"]
    assert detail["stats"]["last_price_brl_t"] == detail["series"][-1]["price_brl_t"]

    # Backtest rows are exactly the frozen out-of-sample predictions.
    frozen = pd.read_csv(model_path.parent / "test-predictions.csv", dtype=str)
    frozen = frozen[frozen.route_id == route_id]
    assert {b["month"] for b in detail["backtest"]} == set(frozen.month)
    for row in frozen.itertuples():
        month = next(b for b in detail["backtest"] if b["month"] == row.month)
        assert month["actual"] == float(row.actual)
        assert month["predictions"][row.model] == round(float(row.predicted), 2)
    assert set(detail["overall_test"]) == set(card["models"])


def test_history_api_requires_shipper_and_validates_route(app_db, identity):
    client, engine = app_db
    assert client.get(PATH).status_code == 401
    carrier = insert_profile(engine, profile_type=ProfileType.CARRIER)
    carrier_headers = {"Authorization": "Bearer " + identity(carrier)}
    assert client.get(PATH, headers=carrier_headers).status_code == 403
    shipper = insert_profile(engine, profile_type=ProfileType.SHIPPER)
    headers = {"Authorization": "Bearer " + identity(shipper)}
    listing = client.get(PATH, headers=headers)
    assert listing.status_code == 200 and listing.json()["status"] == "READY"
    route_id = listing.json()["routes"][0]["route_id"]
    detail = client.get(f"{PATH}/{route_id}", headers=headers)
    assert detail.status_code == 200, detail.text
    assert detail.json()["series"]
    assert client.get(f"{PATH}/9999999>9999998", headers=headers).status_code == 404
    assert client.get(f"{PATH}/not-a-route", headers=headers).status_code == 422
