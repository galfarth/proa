"""Opt-in exploratory run using the existing candidates; never writes current.json."""

import argparse
import json
import warnings
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import sklearn

from app.ml.evaluation.metrics import metrics
from app.ml.preprocessing.conab import CATEGORICAL, NUMERIC, load_survey
from app.ml.preprocessing.dataset import temporal_split
from app.ml.training.train import candidates


def run(dataset, municipalities, evidence, output):
    frame, quality = load_survey(dataset, municipalities)
    if frame.empty:
        raise ValueError("INSUFFICIENT_DATA: no accepted survey rows")
    source_review = json.loads(evidence.read_text(encoding="utf-8"))
    if (
        source_review["dataset_hash"] != quality["dataset_hash"]
        or not source_review["samples_verified"]
    ):
        raise ValueError("Source review missing or does not match dataset")
    if set(frame.source_url) - {x["url"] for x in source_review["documents"]}:
        raise ValueError("Unreviewed source document")
    train, validation, test = temporal_split(frame)
    columns = CATEGORICAL + NUMERIC
    models, results, fit_warnings = candidates(CATEGORICAL, NUMERIC), {}, {}
    for name, model in models.items():
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            model.fit(train[columns], train.freight_per_ton)
        fit_warnings[name] = [str(w.message) for w in caught]
        results[name] = {
            key: metrics(part.freight_per_ton, model.predict(part[columns]))
            for key, part in [("validation", validation), ("test", test)]
        }
    winner = min(
        results,
        key=lambda n: (
            results[n]["validation"]["MAE"],
            results[n]["validation"]["RMSE"],
        ),
    )
    output.mkdir(parents=True, exist_ok=False)
    prediction_rows = []
    for name, model in models.items():
        joblib.dump(model, output / (name + ".joblib"))
        for row, prediction in zip(
            test.to_dict("records"), model.predict(test[columns]), strict=True
        ):
            prediction_rows.append(
                {
                    "model": name,
                    "csv_line": row["csv_line"],
                    "date": str(row["date"]),
                    "route_key": row["route_key"],
                    "distance_km": row["distance_km"],
                    "actual": row["freight_per_ton"],
                    "predicted": float(prediction),
                    "absolute_error": abs(float(prediction) - row["freight_per_ton"]),
                    "source_url": row["source_url"],
                }
            )
    groups = {}
    for name in models:
        rows = [r for r in prediction_rows if r["model"] == name]
        groups[name] = {}
        for group in ["route_key", "distance_band"]:
            buckets = {}
            for r in rows:
                key = (
                    r["route_key"]
                    if group == "route_key"
                    else (
                        "0–500"
                        if r["distance_km"] <= 500
                        else "501–1500"
                        if r["distance_km"] <= 1500
                        else ">1500"
                    )
                )
                buckets.setdefault(key, []).append(r)
            groups[name][group] = {
                k: {
                    "n": len(v),
                    "MAE": float(np.mean([r["absolute_error"] for r in v])),
                }
                for k, v in buckets.items()
            }
    card = {
        "status": "EXPLORATORY_ONLY",
        "production_status": "BLOCKED",
        "model_version": output.name,
        "quality": quality,
        "source_review": source_review,
        "features": columns,
        "target": "freight_per_ton",
        "unit": "BRL_PER_TON",
        "seed": 42,
        "trained_at": datetime.now(UTC).isoformat(),
        "sklearn_version": sklearn.__version__,
        "models": results,
        "selected_by_validation_only": winner,
        "warnings": fit_warnings,
        "selection_rule": "Lowest validation MAE, then RMSE; never test metrics",
        "partitions": {
            name: {
                "rows": len(p),
                "months": sorted(str(x) for x in p.date.unique()),
                "routes": p.route_key.nunique(),
                "price_range": [
                    float(p.freight_per_ton.min()),
                    float(p.freight_per_ton.max()),
                ],
                "unseen_routes_vs_train": len(set(p.route_key) - set(train.route_key)),
            }
            for name, p in [
                ("train", train),
                ("validation", validation),
                ("test", test),
            ]
        },
        "group_errors": groups,
        "limitations": [
            "Monthly CONAB survey, not shipment or contracted freight",
            "Temporal gaps and only 11 observed months; "
            "no operational cargo/vehicle/volume features",
            "No calibrated uncertainty or production promotion; "
            "source review is sampled, not exhaustive",
        ],
        "numeric_ranges": {
            k: [float(train[k].min()), float(train[k].max())] for k in NUMERIC
        },
        "categories": {k: sorted(train[k].unique().tolist()) for k in CATEGORICAL},
    }
    (output / "model-card.json").write_text(
        json.dumps(card, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (output / "test-predictions.json").write_text(
        json.dumps(prediction_rows, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return card


def smoke_predict(directory, row):
    card = json.loads((directory / "model-card.json").read_text(encoding="utf-8"))
    if any(k not in row for k in card["features"]):
        return {"status": "INSUFFICIENT_DATA"}
    if any(row[k] not in v for k, v in card["categories"].items()) or any(
        not lo <= row[k] <= hi for k, (lo, hi) in card["numeric_ranges"].items()
    ):
        return {"status": "INSUFFICIENT_DATA"}
    import pandas as pd

    model = joblib.load(directory / (card["selected_by_validation_only"] + ".joblib"))
    value = float(model.predict(pd.DataFrame([row])[card["features"]])[0])
    if not np.isfinite(value) or value <= 0:
        return {"status": "INSUFFICIENT_DATA"}
    return {"status": "EXPLORATORY_ONLY", "freight_per_ton": value}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for flag in ["dataset", "municipalities", "evidence", "output"]:
        parser.add_argument("--" + flag, type=Path, required=True)
    args = parser.parse_args()
    card = run(args.dataset, args.municipalities, args.evidence, args.output)
    print(
        json.dumps(
            {
                k: card[k]
                for k in ["status", "production_status", "partitions", "models"]
            },
            indent=2,
        )
    )
