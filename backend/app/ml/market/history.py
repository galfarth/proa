"""Route history and frozen backtest of the serving monthly model.

Reads only what the selected artifact already recorded: the CONAB survey it was
trained on and the out-of-sample predictions of its frozen test months. Nothing
is retrained per request, so the page answers instantly and every number is the
one the published metrics were computed from.
"""

from functools import lru_cache
from pathlib import Path

import pandas as pd

from app.ml.market.acquire import sha256
from app.ml.market.service import ARTIFACTS, BUNDLED, load

SURVEYS = BUNDLED.parent / "monthly-survey"
ROUTE_COLUMNS = [
    "route_id",
    "origin_city",
    "origin_state",
    "destination_city",
    "destination_state",
]


@lru_cache(maxsize=4)
def _frames(version: str, directory: str, card_items: tuple) -> tuple:
    card = dict(card_items)
    survey_path = SURVEYS / card["dataset_sha256"] / "survey.csv"
    if sha256(survey_path) != card["dataset_sha256"]:
        raise ValueError("Monthly survey integrity check failed")
    predictions_path = Path(directory) / "test-predictions.csv"
    if sha256(predictions_path) != card["test_predictions_sha256"]:
        raise ValueError("Frozen predictions integrity check failed")
    survey = pd.read_csv(survey_path, dtype={"route_id": str})
    predictions = pd.read_csv(predictions_path, dtype={"route_id": str})
    return survey, predictions


def _load(artifacts: Path):
    card, model_path = load(artifacts)
    keys = ("dataset_sha256", "test_predictions_sha256")
    survey, predictions = _frames(
        card["model_version"],
        str(model_path.parent),
        tuple((key, card[key]) for key in keys),
    )
    return card, survey, predictions


def _change(series: pd.Series, month: str, months_back: int) -> float | None:
    previous = (pd.Period(month, "M") - months_back).strftime("%Y-%m")
    if previous not in series.index or not series[previous]:
        return None
    return round((series[month] / series[previous] - 1) * 100, 2)


def routes(artifacts: Path = ARTIFACTS) -> dict:
    card, survey, predictions = _load(artifacts)
    covered = {route["route_id"] for route in card["covered_routes"]}
    tested = set(predictions.route_id)
    rows = []
    for route_id, group in survey.groupby("route_id", sort=False):
        group = group.sort_values("month")
        latest = group.iloc[-1]
        rows.append(
            {
                **{key: str(latest[key]) for key in ROUTE_COLUMNS},
                "observations": len(group),
                "first_month": str(group.month.iloc[0]),
                "last_month": str(latest.month),
                "last_price_brl_t": float(latest.price_brl_t),
                "covered": route_id in covered,
                "backtested": route_id in tested,
            }
        )
    rows.sort(
        key=lambda r: (
            not r["covered"],
            not r["backtested"],
            r["origin_city"],
            r["destination_city"],
        )
    )
    return {
        "status": "READY",
        "model_version": card["model_version"],
        "reference_month": card["reference_month"],
        "test_months": card["partitions"]["test"]["months"],
        "routes": rows,
    }


def route_history(route_id: str, artifacts: Path = ARTIFACTS) -> dict | None:
    card, survey, predictions = _load(artifacts)
    group = survey[survey.route_id == route_id].sort_values("month")
    if group.empty:
        return None
    latest = group.iloc[-1]
    prices = group.set_index("month").price_brl_t
    last_12 = group.tail(12).price_brl_t
    tested = predictions[predictions.route_id == route_id]
    backtest = []
    for month, rows in tested.groupby("month", sort=True):
        backtest.append(
            {
                "month": str(month),
                "actual": float(rows.actual.iloc[0]),
                "predictions": {
                    str(r.model): round(float(r.predicted), 2)
                    for r in rows.itertuples()
                },
            }
        )
    metrics = {
        str(model): {
            "MAE": round(float(rows.absolute_error.mean()), 2),
            "MAPE": round(float((rows.absolute_error / rows.actual).mean() * 100), 2),
            "rows": len(rows),
        }
        for model, rows in tested.groupby("model")
    }
    covered = next(
        (r for r in card["covered_routes"] if r["route_id"] == route_id), None
    )
    return {
        "status": "READY",
        "route": {key: str(latest[key]) for key in ROUTE_COLUMNS}
        | {"reported_distance_km": float(latest.source_distance_km)},
        "series": [
            {
                "month": str(r.month),
                "price_brl_t": float(r.price_brl_t),
                "source_url": str(r.source_url),
                "source_page": int(r.source_page),
            }
            for r in group.itertuples()
        ],
        "stats": {
            "last_month": str(latest.month),
            "last_price_brl_t": float(latest.price_brl_t),
            "change_1m_pct": _change(prices, latest.month, 1),
            "change_12m_pct": _change(prices, latest.month, 12),
            "min_brl_t": float(group.price_brl_t.min()),
            "max_brl_t": float(group.price_brl_t.max()),
            "mean_last_12_brl_t": round(float(last_12.mean()), 2),
        },
        "covered": covered is not None,
        "selected_model": card["selected_model"],
        "reference_month": card["reference_month"],
        "target_month": card["target_month"],
        "test_months": card["partitions"]["test"]["months"],
        "backtest": backtest,
        "route_metrics": metrics,
        "overall_test": {
            name: values["test"] for name, values in card["models"].items()
        },
    }
