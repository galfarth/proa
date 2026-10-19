"""CLI only. No HTTP training, generated data, or fitting on validation/test."""

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import sklearn
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import LinearRegression
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVR

from app.ml.evaluation.metrics import metrics
from app.ml.preprocessing.dataset import (
    CATEGORICAL,
    FEATURES,
    NUMERIC,
    TARGET,
    features,
    load_dataset,
    temporal_split,
)
from app.ml.preprocessing.review import review

ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / "data/raw/fretes_historicos.csv"


def candidates(categorical=None, numeric=None):
    categorical = CATEGORICAL if categorical is None else categorical
    numeric = NUMERIC if numeric is None else numeric
    estimators = {
        "BASELINE": DummyRegressor(strategy="median"),
        "RLM": LinearRegression(),
        "SVR": SVR(C=10),
        "MLP": MLPRegressor(
            hidden_layer_sizes=(64, 32),
            max_iter=1000,
            random_state=42,
            early_stopping=False,
        ),
    }
    return {
        name: Pipeline(
            [
                (
                    "preprocessing",
                    ColumnTransformer(
                        [
                            ("numeric", StandardScaler(), numeric),
                            (
                                "categorical",
                                OneHotEncoder(
                                    handle_unknown="ignore", sparse_output=False
                                ),
                                categorical,
                            ),
                        ]
                    ),
                ),
                (
                    "model",
                    TransformedTargetRegressor(
                        regressor=estimator, transformer=StandardScaler()
                    ),
                ),
            ]
        )
        for name, estimator in estimators.items()
    }


def train(path=DATASET, artifacts=ROOT / "artifacts"):
    if not path.exists():
        return {"status": "MODEL_NOT_TRAINED"}
    preflight = review(path)
    if preflight["status"] != "READY_FOR_TRAINING":
        return preflight
    frame, cleaning = load_dataset(path)
    try:
        train_set, validation, test = temporal_split(frame)
    except ValueError:
        return {"status": "INSUFFICIENT_DATA", "cleaning": cleaning}
    models, results = candidates(), {}
    for name, model in models.items():
        model.fit(features(train_set), train_set[TARGET])
        results[name] = metrics(validation[TARGET], model.predict(features(validation)))
    # Primary MAE, then RMSE, selected only on validation. Test remains untouched.
    winner = min(results, key=lambda n: (results[n]["MAE"], results[n]["RMSE"]))
    tested = {
        name: metrics(test[TARGET], m.predict(features(test)))
        for name, m in models.items()
    }
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    version = datetime.now(UTC).strftime("%Y%m%dT%H%M%S%fZ") + "-" + digest[:12]

    def period(data):
        return [str(data.date.min()), str(data.date.max())]

    card = {
        "status": "READY",
        "model_version": version,
        "model": winner,
        "dataset_hash": digest,
        "provenance": preflight["provenance"],
        "sample_count": len(frame),
        "training_period": period(train_set),
        "validation_period": period(validation),
        "test_period": period(test),
        "features": FEATURES,
        "target": TARGET,
        "validation_metrics": results,
        "test_metrics": tested,
        "metrics": tested[winner],
        "trained_at": datetime.now(UTC).isoformat(),
        "cleaning": cleaning,
        "sklearn_version": sklearn.__version__,
        "selection_rule": "Lowest validation MAE, then RMSE; no test-based selection",
        "confidence": None,
        "prediction_interval": None,
        "limitations": "Confiança e intervalo não calibrados; sem garantia de preço.",
        "numeric_ranges": {
            k: [
                float(features(train_set)[k].min()),
                float(features(train_set)[k].max()),
            ]
            for k in NUMERIC
        },
        "categories": {k: sorted(train_set[k].unique().tolist()) for k in CATEGORICAL},
    }
    destination = artifacts / version
    destination.mkdir(parents=True, exist_ok=False)
    joblib.dump(models[winner], destination / "model.joblib")
    (destination / "model-card.json").write_text(
        json.dumps(card, indent=2, ensure_ascii=False)
    )
    # Switch manifest only after both immutable artifacts exist.
    temp = artifacts / "current.tmp"
    temp.write_text(json.dumps({"version": version}))
    temp.replace(artifacts / "current.json")
    return card


if __name__ == "__main__":
    print(json.dumps(train(), indent=2, ensure_ascii=False))
