"""Additional exploratory diagnostics. No artifact overwrite or promotion."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

from app.ml.evaluation.metrics import metrics
from app.ml.preprocessing.conab import CATEGORICAL, NUMERIC, load_survey
from app.ml.preprocessing.dataset import temporal_split
from app.ml.training.train import candidates

FEATURES = CATEGORICAL + NUMERIC


def unseen_split(train, test, seed):
    routes = sorted(set(train.route_key) | set(test.route_key))
    ranked = sorted(
        routes, key=lambda r: hashlib.sha256(f"{seed}:{r}".encode()).hexdigest()
    )
    held_out = set(ranked[: max(1, len(ranked) // 5)])
    return train[~train.route_key.isin(held_out)], test[test.route_key.isin(held_out)]


def evaluate(train, test):
    if len(train) < 2 or len(test) < 2:
        raise ValueError("INSUFFICIENT_DATA")
    assert train.date.max() < test.date.min()
    result = {}
    for name, model in candidates(CATEGORICAL, NUMERIC).items():
        if name not in {"BASELINE", "RLM"}:
            continue
        model.fit(train[FEATURES], train.freight_per_ton)
        scaler = model.named_steps["preprocessing"].named_transformers_["numeric"]
        assert np.allclose(scaler.mean_, train[NUMERIC].mean())
        encoder = model.named_steps["preprocessing"].named_transformers_["categorical"]
        assert all(
            set(c) == set(train[k])
            for k, c in zip(CATEGORICAL, encoder.categories_, strict=True)
        )
        result[name] = metrics(test.freight_per_ton, model.predict(test[FEATURES]))
    return {
        "train_rows": len(train),
        "test_rows": len(test),
        "train_last_month": str(train.date.max()),
        "test_months": sorted(str(d) for d in test.date.unique()),
        "train_routes": train.route_key.nunique(),
        "test_routes": test.route_key.nunique(),
        "route_overlap": len(set(train.route_key) & set(test.route_key)),
        "train_only_preprocessing_verified": True,
        "metrics": result,
    }


def run(dataset, municipalities, original_card):
    frame, quality = load_survey(dataset, municipalities)
    card = json.loads(original_card.read_text())
    if card["quality"]["dataset_hash"] != quality["dataset_hash"]:
        raise ValueError("Dataset differs from reviewed experiment")
    train, _, test = temporal_split(frame)
    route_tests = {}
    for seed in (42, 43, 44):
        seen, unseen = unseen_split(train, test, seed)
        assert not set(seen.route_key) & set(unseen.route_key)
        route_tests[str(seed)] = evaluate(seen, unseen)
    dates = sorted(frame.date.unique())
    forward = {
        str(day): evaluate(frame[frame.date < day], frame[frame.date == day])
        for day in dates[6:]
    }
    return {
        "status": "EXPLORATORY_DIAGNOSTICS",
        "dataset_hash": quality["dataset_hash"],
        "original_selection_preserved": card["selected_by_validation_only"],
        "features": FEATURES,
        "route_holdouts": route_tests,
        "expanding_window": forward,
        "leakage_review": {
            "target_and_source_metadata_excluded_from_features": True,
            "duplicate_route_months": int(
                frame.duplicated(["route_key", "date"]).sum()
            ),
            "source_documents_overlap_original_train_test": sorted(
                set(train.source_url) & set(test.source_url)
            ),
            "publication_time_backtest": (
                "NOT_VALIDATED: publication timestamps absent; "
                "documents include retrospective prices"
            ),
            "scope": (
                "Temporal survey experiment, not a historical "
                "real-time forecasting backtest"
            ),
        },
        "production_promoted": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for name in ("dataset", "municipalities", "original-card", "output"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    result = run(args.dataset, args.municipalities, args.original_card)
    with args.output.open("x") as out:
        json.dump(result, out, ensure_ascii=False, indent=2)
    print("Exploratory diagnostics saved; no model promoted.")
