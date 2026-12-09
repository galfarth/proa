"""Serve only integrity-checked, locally trained monthly survey artifacts."""

import json
import math
import re
from pathlib import Path

import joblib
import pandas as pd
import sklearn

from app.ml.market.acquire import sha256
from app.ml.market.schemas import (
    MarketCatalog,
    MarketEstimate,
    MarketOverview,
    MarketRequest,
    RouteEstimate,
)
from app.ml.market.training import ARTIFACTS, FEATURES, code_digest, encode_month

BUNDLED = Path(__file__).resolve().parents[1] / "bundled/market"

UNAVAILABLE = (
    "O modelo mensal não está disponível. "
    "Confira a instalação dos artefatos versionados."
)


def load(artifacts: Path = ARTIFACTS) -> tuple[dict, Path]:
    if artifacts == ARTIFACTS and not (artifacts / "market-current.json").exists():
        artifacts = BUNDLED
    manifest = json.loads(
        (artifacts / "market-current.json").read_text(encoding="utf-8")
    )
    version = manifest["version"]
    if not isinstance(version, str) or not re.fullmatch(
        r"market-[a-zA-Z0-9-]+", version
    ):
        raise ValueError("Invalid artifact version")
    directory = (artifacts / version).resolve()
    if directory.parent != artifacts.resolve():
        raise ValueError("Invalid artifact directory")
    card_path = directory / "model-card.json"
    if sha256(card_path) != manifest["card_sha256"]:
        raise ValueError("Model card integrity check failed")
    card = json.loads(card_path.read_text(encoding="utf-8"))
    if (
        card["status"] != "MONTHLY_SURVEY_ESTIMATOR"
        or card["model_version"] != version
        or card["features"] != FEATURES
        or card["sklearn_version"] != sklearn.__version__
        or card["code_sha256"] != code_digest()
    ):
        raise ValueError("Incompatible monthly artifact")
    model_path = (directory / "model.joblib").resolve()
    if model_path.parent != directory or sha256(model_path) != card["model_sha256"]:
        raise ValueError("Model integrity check failed")
    return card, model_path


def _partition(card: dict, name: str) -> dict:
    """A partition summary of the model card, or {} for older cards."""
    return (card.get("partitions") or {}).get(name) or {}


def catalog(artifacts: Path = ARTIFACTS) -> MarketCatalog:
    try:
        card, _ = load(artifacts)
        return MarketCatalog(
            status="READY",
            message="Estimativa mensal da pesquisa de preços CONAB disponível.",
            model_version=card["model_version"],
            dataset_version=card["dataset_sha256"],
            source=card["source"],
            selected_model=card["selected_model"],
            reference_month=card["reference_month"],
            target_month=card["target_month"],
            records=card["records"],
            supervised_samples=(card.get("preparation") or {}).get(
                "supervised_samples"
            ),
            train_rows=_partition(card, "train").get("rows"),
            test_months=_partition(card, "test").get("months") or [],
            historical_routes=card["routes"],
            months=card["months"],
            routes=card["covered_routes"],
            models=card["models"],
            limitations=card["limitations"],
            refit_description=card["serving_refit"],
        )
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ImportError):
        return MarketCatalog(status="UNAVAILABLE", message=UNAVAILABLE)


def _features(month: str, routes: list[dict]) -> pd.DataFrame:
    rows = [
        {
            "month": month,
            "origin_id": route["origin_id"],
            "destination_id": route["destination_id"],
            "lag_price": route["last_price_brl_t"],
            "lag_distance": route["reported_distance_km"],
        }
        for route in routes
    ]
    return encode_month(pd.DataFrame(rows))[FEATURES]


def overview(artifacts: Path = ARTIFACTS) -> MarketOverview:
    """Estimate every covered route for the target month with one model load."""
    summary = catalog(artifacts)
    if summary.status != "READY":
        return MarketOverview(**summary.model_dump())
    try:
        card, model_path = load(artifacts)
        routes = card["covered_routes"]
        model = joblib.load(model_path)
        values = model.predict(_features(card["target_month"], routes))
        estimates = [
            RouteEstimate(route=route, price_brl_t=round(float(value), 2))
            for route, value in zip(routes, values, strict=True)
            if math.isfinite(float(value)) and float(value) > 0
        ]
        return MarketOverview(**summary.model_dump(), estimates=estimates)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ImportError):
        return MarketOverview(status="UNAVAILABLE", message=UNAVAILABLE)


def estimate(request: MarketRequest, artifacts: Path = ARTIFACTS) -> MarketEstimate:
    try:
        card, model_path = load(artifacts)
        route = next(
            (r for r in card["covered_routes"] if r["route_id"] == request.route_id),
            None,
        )
        if route is None or request.target_month != card["target_month"]:
            return MarketEstimate(
                status="OUT_OF_COVERAGE",
                message=(
                    "Selecione uma rota coberta e a próxima competência mensal "
                    "disponível."
                ),
                model_version=card["model_version"],
            )
        # No remote pickle/upload is accepted. Both manifest and model bytes were
        # verified above; the artifact is produced by the local training CLI.
        model = joblib.load(model_path)
        value = float(model.predict(_features(request.target_month, [route]))[0])
        if not math.isfinite(value) or value <= 0:
            return MarketEstimate(
                status="OUT_OF_COVERAGE",
                message=(
                    "O modelo não produziu uma estimativa positiva e finita "
                    "para este recorte."
                ),
            )
        return MarketEstimate(
            status="ESTIMATED",
            message="Estimativa da próxima competência da pesquisa mensal CONAB.",
            price_brl_t=round(value, 2),
            model_version=card["model_version"],
            dataset_version=card["dataset_sha256"],
            selected_model=card["selected_model"],
            source=card["source"],
            route=route,
            test_metrics=card["models"][card["selected_model"]]["test"],
            limitations=card["limitations"],
        )
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ImportError):
        return MarketEstimate(status="UNAVAILABLE", message=UNAVAILABLE)
