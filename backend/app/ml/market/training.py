"""Temporal selection of a next-month CONAB survey estimator.

Only consecutive, previously observed route months become features. This is not
a shipment model. Test performance never determines model or route selection.
"""

import argparse
import hashlib
import json
import warnings
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn

from app.ml.evaluation.metrics import metrics
from app.ml.market.acquire import ROOT, sha256
from app.ml.market.estimators import PreviousMonthRegressor
from app.ml.training.train import candidates

PROTOCOL = "conab-next-month-1"
CATEGORICAL = ["origin_id", "destination_id"]
NUMERIC = ["lag_price", "lag_distance", "month_sin", "month_cos", "year"]
FEATURES = CATEGORICAL + NUMERIC
ARTIFACTS = ROOT / "artifacts"
LIMITATIONS = [
    "Estima o próximo valor mensal da pesquisa CONAB em R$/t, "
    "para rotas já observadas.",
    "Pesquisa agregada de preços; não são viagens realizadas, CT-es "
    "ou propostas contratadas.",
    "Produto específico, embalagem, volume, veículo e eixos não integram o modelo.",
    "As distâncias são os KM informados pela CONAB; o método rodoviário "
    "não foi verificado.",
    "Validação retrospectiva por competência; a disponibilidade histórica "
    "exata dos arquivos não é comprovada.",
    "Amostra regional e lacunas de coleta limitam a generalização. "
    "Rotas novas são recusadas.",
    "Não há intervalo de confiança calibrado, garantia de contratação "
    "ou comparação automática com ANTT.",
    "Extração automática com conferência amostral; os preços não receberam "
    "auditoria independente integral.",
    "O boletim costuma sair no mês seguinte à referência. A estimativa pode "
    "ser feita durante a competência alvo; não promete 30 dias de antecedência.",
]


def code_digest() -> str:
    files = [
        Path(__file__),
        Path(__file__).with_name("estimators.py"),
        Path(__file__).with_name("importer.py"),
        ROOT / "training/train.py",
        ROOT / "evaluation/metrics.py",
    ]
    return hashlib.sha256(b"\n".join(p.read_bytes() for p in files)).hexdigest()


def encode_month(frame: pd.DataFrame) -> pd.DataFrame:
    result = frame.copy()
    dates = pd.to_datetime(result["month"] + "-01")
    result["month_sin"] = np.sin(2 * np.pi * dates.dt.month / 12)
    result["month_cos"] = np.cos(2 * np.pi * dates.dt.month / 12)
    result["year"] = dates.dt.year
    return result


def samples(frame: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    if frame.duplicated(["route_id", "month"]).any():
        raise ValueError("Duplicate route/month; deduplicate with provenance first")
    result = frame.sort_values(["route_id", "month"]).copy()
    # Use the latest displayed publication/revision timestamp conservatively.
    # This still cannot prove the availability of the exact historical PDF bytes.
    result["available_at"] = (
        result[["published_at", "modified_at"]].fillna("").max(axis=1)
    )
    groups = result.groupby("route_id", sort=False)
    result["lag_month"] = groups["month"].shift(1)
    result["lag_price"] = groups["price_brl_t"].shift(1)
    result["lag_distance"] = groups["source_distance_km"].shift(1)
    result["issued_at"] = groups["available_at"].shift(1)
    current = pd.to_datetime(result.month + "-01")
    previous = pd.to_datetime(result.lag_month + "-01", errors="coerce")
    delta = (
        (current.dt.year - previous.dt.year) * 12 + current.dt.month - previous.dt.month
    )
    issued = pd.to_datetime(result.issued_at, errors="coerce")
    available = pd.to_datetime(result.available_at, errors="coerce")
    end_of_month = pd.to_datetime(result.month.map(next_month) + "-01")
    availability_ok = issued.notna() & (issued < end_of_month) & (issued < available)
    usable = result[(delta == 1) & availability_ok].copy()
    if usable.empty:
        raise ValueError("No consecutive monthly observations")
    return encode_month(usable).sort_values(["month", "route_id"]), {
        "input_records": len(frame),
        "supervised_samples": len(usable),
        "first_observation_or_gap_excluded": int((delta != 1).sum()),
        "availability_excluded": int(((delta == 1) & ~availability_ok).sum()),
        "rule": (
            "Previous calendar month on the same route; document/revision available "
            "before target month end and target publication; no interpolation"
        ),
    }


def split(frame: pd.DataFrame) -> dict[str, pd.DataFrame]:
    months = sorted(frame.month.unique())
    if len(months) < 12 or len(frame) < 100:
        raise ValueError(
            "At least 12 target months and 100 lagged observations required"
        )
    a, b = int(len(months) * 0.6), int(len(months) * 0.8)
    partitions = {
        "train": frame[frame.month.isin(months[:a])].copy(),
        "validation": frame[frame.month.isin(months[a:b])].copy(),
        "test": frame[frame.month.isin(months[b:])].copy(),
    }
    # Prevent labels published/revised after the next partition's earliest issue
    # from entering fitting or model selection.
    validation_issue = partitions["validation"].issued_at.min()
    test_issue = partitions["test"].issued_at.min()
    partitions["train"] = partitions["train"][
        partitions["train"].available_at <= validation_issue
    ]
    partitions["validation"] = partitions["validation"][
        partitions["validation"].available_at <= test_issue
    ]
    return partitions


def score(actual, predicted) -> dict:
    if len(actual) == 1:
        error = abs(float(np.asarray(actual)[0]) - float(np.asarray(predicted)[0]))
        return {
            "MAE": error,
            "RMSE": error,
            "MAPE": error / float(np.asarray(actual)[0]) * 100,
            "R2": None,
            "rows": 1,
        }
    result = metrics(actual, predicted)
    if np.ptp(np.asarray(actual)) == 0:
        result["R2"] = None
    return {**result, "rows": len(actual)}


def select_model(validation: dict) -> str:
    return min(
        validation,
        key=lambda name: (validation[name]["MAE"], validation[name]["RMSE"], name),
    )


def next_month(month: str) -> str:
    year, value = map(int, month.split("-"))
    return f"{year + value // 12:04d}-{value % 12 + 1:02d}"


def train(processed: Path, artifacts: Path = ARTIFACTS) -> dict:
    provenance = json.loads((processed / "provenance.json").read_text(encoding="utf-8"))
    dataset = processed / "survey.csv"
    digest = sha256(dataset)
    if digest != provenance["dataset_sha256"]:
        raise ValueError("Dataset hash does not match provenance")
    frame = pd.read_csv(dataset, dtype={"origin_id": str, "destination_id": str})
    prepared, preparation = samples(frame)
    parts = split(prepared)
    known = set(parts["train"].route_id)
    evaluation = {
        name: part[part.route_id.isin(known)].copy() for name, part in parts.items()
    }
    if any(part.empty for part in evaluation.values()):
        raise ValueError("No known-route samples in a temporal partition")
    if len(evaluation["train"]) < 50 or any(
        evaluation[p].month.nunique() < 2 for p in ["validation", "test"]
    ):
        raise ValueError("Insufficient known-route temporal evaluation coverage")
    models = candidates(CATEGORICAL, NUMERIC)
    models["BASELINE"] = PreviousMonthRegressor()
    validation, fit_warnings = {}, {}
    for name, model in models.items():
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            model.fit(evaluation["train"][FEATURES], evaluation["train"].price_brl_t)
        fit_warnings[name] = sorted({str(w.message) for w in caught})
        validation[name] = score(
            evaluation["validation"].price_brl_t,
            model.predict(evaluation["validation"][FEATURES]),
        )
    winner = select_model(validation)
    results, predictions, route_errors = {}, [], {}
    for name, model in models.items():
        test = evaluation["test"]
        predicted = model.predict(test[FEATURES])
        if not np.isfinite(predicted).all():
            raise ValueError(f"Non-finite predictions: {name}")
        results[name] = {
            "validation": validation[name],
            "test": score(test.price_brl_t, predicted),
        }
        for row, value in zip(test.to_dict("records"), predicted, strict=True):
            predictions.append(
                {
                    "model": name,
                    "route_id": row["route_id"],
                    "month": row["month"],
                    "actual": row["price_brl_t"],
                    "predicted": float(value),
                    "absolute_error": abs(row["price_brl_t"] - float(value)),
                    "source_url": row["source_url"],
                    "source_page": row["source_page"],
                }
            )
        if name == winner:
            scored = test.assign(predicted=predicted)
            route_errors = {
                route: score(group.price_brl_t, group.predicted)
                for route, group in scored.groupby("route_id")
            }
    reference = str(frame.month.max())
    target = next_month(reference)
    history_counts = prepared.groupby("route_id").size()
    routes = []
    for route, group in frame.groupby("route_id", sort=True):
        latest = group.sort_values("month").iloc[-1]
        error = route_errors.get(route)
        # Fixed coverage counts; never thresholds on observed test errors.
        if (
            route not in known
            or latest.month != reference
            or history_counts.get(route, 0) < 6
            or not error
            or error["rows"] < 3
        ):
            continue
        routes.append(
            {
                "route_id": route,
                **{
                    f"{side}_{key}": str(latest[f"{side}_{key}"])
                    for side in ["origin", "destination"]
                    for key in ["id", "city", "state"]
                },
                "reference_month": reference,
                "target_month": target,
                "reference_available_at": max(
                    str(latest[k]) if pd.notna(latest[k]) else ""
                    for k in ["published_at", "modified_at"]
                ),
                "last_price_brl_t": float(latest.price_brl_t),
                "reported_distance_km": float(latest.source_distance_km),
                "observations": len(group),
                "lagged_samples": int(history_counts[route]),
                "source_url": str(latest.source_url),
                "source_page": int(latest.source_page),
                "test_metrics": error,
            }
        )
    if not routes:
        raise ValueError("No routes with recent data and at least 3 holdout samples")
    code_hash = code_digest()
    version = f"market-{PROTOCOL}-{digest[:12]}-{code_hash[:8]}"
    directory = artifacts / version
    directory.mkdir(parents=True, exist_ok=False)
    # Preserve the evaluated artifact, then refit only the selected family on all
    # observed training pairs. Published metrics remain those of the frozen split.
    joblib.dump(models[winner], directory / "evaluated-model.joblib")
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        serving = models[winner].fit(prepared[FEATURES], prepared.price_brl_t)
    joblib.dump(serving, directory / "model.joblib")
    pd.DataFrame(predictions).to_csv(directory / "test-predictions.csv", index=False)
    selected_errors = [r for r in predictions if r["model"] == winner]
    card = {
        "status": "MONTHLY_SURVEY_ESTIMATOR",
        "protocol": PROTOCOL,
        "model_version": version,
        "selected_model": winner,
        "selection_rule": (
            "Lowest validation MAE, then RMSE; test not used for selection"
        ),
        "baseline": "Previous calendar month rate on the same route",
        "features": FEATURES,
        "selected_model_features": ["lag_price"] if winner == "BASELINE" else FEATURES,
        "target": "next_month_survey_price_brl_t",
        "unit": "R$/t",
        "source": "CONAB — pesquisa mensal de preços de frete",
        "observation_unit": "MONTHLY_ROUTE_PRICE_SURVEY",
        "dataset_sha256": digest,
        "code_sha256": code_hash,
        "model_sha256": sha256(directory / "model.joblib"),
        "evaluated_model_sha256": sha256(directory / "evaluated-model.joblib"),
        "test_predictions_sha256": sha256(directory / "test-predictions.csv"),
        "sklearn_version": sklearn.__version__,
        "trained_at": datetime.now(UTC).isoformat(),
        "seed": 42,
        "records": len(frame),
        "routes": int(frame.route_id.nunique()),
        "months": sorted(frame.month.unique().tolist()),
        "reference_month": reference,
        "target_month": target,
        "preparation": preparation,
        "partitions": {
            name: {
                "rows": len(part),
                "known_route_rows": len(evaluation[name]),
                "unseen_route_rows": len(part) - len(evaluation[name]),
                "routes": int(part.route_id.nunique()),
                "months": sorted(part.month.unique().tolist()),
            }
            for name, part in parts.items()
        },
        "availability_purged_samples": len(prepared)
        - sum(len(part) for part in parts.values()),
        "availability_rule": (
            "Train/validation labels published/revised no later than earliest issue "
            "in next partition; page dates do not certify historical PDF versions"
        ),
        "models": results,
        "selected_error_analysis": {
            "absolute_error_quantiles_brl_t": {
                str(q): float(
                    np.quantile([r["absolute_error"] for r in selected_errors], q)
                )
                for q in [0.5, 0.9, 0.95]
            },
            "worst_cases": sorted(
                selected_errors, key=lambda r: r["absolute_error"], reverse=True
            )[:10],
            "route_metrics": route_errors,
            "unseen_routes": "Excluded from deployment; no new-route promise",
        },
        "fit_warnings": fit_warnings,
        "serving_fit_warnings": sorted({str(w.message) for w in caught}),
        "serving_refit": (
            "Selected family refit on all available pairs after frozen test evaluation"
        ),
        "coverage_rule": (
            "Known train route, >=6 lag pairs, >=3 holdout rows, latest month present; "
            "no error-based exclusion"
        ),
        "covered_routes": routes,
        "limitations": LIMITATIONS,
        "sources": provenance["sources"],
        "quality": {
            k: provenance[k]
            for k in [
                "extracted_cells",
                "records",
                "routes",
                "exclusions_by_reason",
                "transformations",
            ]
        },
        "duplicate_cells_excluded": len(provenance["duplicates"]),
        "conflicting_prices": sum(
            d["conflicting_price"] for d in provenance["duplicates"]
        ),
        "confidence_interval": None,
    }
    (directory / "model-card.json").write_text(
        json.dumps(card, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )
    manifest = {
        "version": version,
        "card_sha256": sha256(directory / "model-card.json"),
    }
    temporary = artifacts / "market-current.tmp"
    temporary.write_text(json.dumps(manifest), encoding="utf-8")
    temporary.replace(artifacts / "market-current.json")
    return card


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--processed",
        type=Path,
        default=ROOT / "data/processed/conab-market-20261029-v2",
    )
    parser.add_argument("--artifacts", type=Path, default=ARTIFACTS)
    args = parser.parse_args()
    card = train(args.processed, args.artifacts)
    print(
        json.dumps(
            {
                key: card[key]
                for key in [
                    "model_version",
                    "selected_model",
                    "records",
                    "routes",
                    "months",
                    "partitions",
                    "models",
                ]
            },
            indent=2,
            ensure_ascii=False,
        )
    )
