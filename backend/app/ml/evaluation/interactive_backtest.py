"""On-demand rolling-origin evaluation for the reviewed CONAB survey.

This is a retrospective academic experiment. It is not an operational forecast:
the CONAB observations are monthly surveys and do not carry publication times.
"""

import json
import warnings
from collections import Counter
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from app.ml.evaluation.metrics import metrics
from app.ml.preprocessing.conab import CATEGORICAL, NUMERIC, load_survey
from app.ml.training.train import candidates

BACKEND = Path(__file__).resolve().parents[3]
REPO = BACKEND.parent
DATASET = BACKEND / "app/ml/data/raw/fretes_historicos.csv"
MUNICIPALITIES = BACKEND / "app/ml/data/raw/ibge_municipalities.json"
SOURCE_REVIEW = (
    REPO / "docs/validation/final-acceptance-2026-10-19/conab-source-review.json"
)
BUNDLED = BACKEND / "app/ml/bundled/conab-reviewed"
if not DATASET.is_file() and (BUNDLED / "fretes_historicos.csv").is_file():
    DATASET = BUNDLED / "fretes_historicos.csv"
    MUNICIPALITIES = BUNDLED / "ibge_municipalities.json"
    SOURCE_REVIEW = BUNDLED / "source-review.json"
FEATURES = CATEGORICAL + NUMERIC
MODEL_NAMES = ("RLM", "SVR", "MLP", "BASELINE")
MIN_TRAIN_MONTHS = 5
MIN_TRAIN_ROWS = 30


def source_status() -> dict:
    """Report missing inputs without exposing server paths or source contents."""
    files = {"CONAB": DATASET, "IBGE": MUNICIPALITIES, "REVIEW": SOURCE_REVIEW}
    missing = [name for name, path in files.items() if not path.is_file()]
    if missing:
        return {"status": "MISSING_FILES", "missing": missing}
    try:
        frame, quality = reviewed_frame()
        if frame.empty:
            return {
                "status": "INVALID",
                "missing": [],
                "reason": "Nenhuma observacao valida.",
            }
        return {"status": "READY", "missing": [], "records": quality["accepted_rows"]}
    except (OSError, ValueError, KeyError, TypeError, UnicodeError):
        return {
            "status": "INVALID",
            "missing": [],
            "reason": "Falha na validacao do formato ou da procedencia.",
        }


def reviewed_frame() -> tuple[pd.DataFrame, dict]:
    """Load only the locally reviewed, immutable source and verify its provenance."""
    if (
        not DATASET.is_file()
        or not MUNICIPALITIES.is_file()
        or not SOURCE_REVIEW.is_file()
    ):
        raise FileNotFoundError("Reviewed CONAB source or its evidence is unavailable")
    frame, quality = load_survey(DATASET, MUNICIPALITIES)
    review = json.loads(SOURCE_REVIEW.read_text(encoding="utf-8"))
    if review.get("dataset_hash") != quality["dataset_hash"] or not review.get(
        "samples_verified"
    ):
        raise ValueError("CONAB source review does not match the current dataset")
    approved_urls = {item["url"] for item in review.get("documents", [])}
    if set(frame.source_url) - approved_urls:
        raise ValueError("Dataset contains a source URL outside the reviewed evidence")
    frame = frame.copy()
    parsed_dates = pd.to_datetime(frame.date)
    frame["month"] = parsed_dates.dt.month.astype(int)
    frame["year"] = parsed_dates.dt.year.astype(int)
    return frame, quality


def catalog() -> dict:
    frame, quality = reviewed_frame()
    route_rows = []
    for route_key, route_frame in frame.groupby("route_key", sort=True):
        first = route_frame.iloc[0]
        months = sorted(pd.to_datetime(route_frame.date).dt.strftime("%Y-%m").unique())
        route_rows.append(
            {
                "route_key": route_key,
                **{key: first[key] for key in CATEGORICAL},
                "observations": len(route_frame),
                "competencies": len(months),
                "supports_backtest": len(route_frame) >= MIN_TRAIN_ROWS + 1
                and len(months) >= MIN_TRAIN_MONTHS + 1,
            }
        )
    review = json.loads(SOURCE_REVIEW.read_text(encoding="utf-8"))
    rejection_reasons = Counter(
        reason for row in quality["rejected_rows"] for reason in row["reasons"]
    )
    states = sorted(
        set(frame.origin_state.astype(str)) | set(frame.destination_state.astype(str))
    )
    observed_dates = sorted(pd.to_datetime(frame.date).dt.strftime("%Y-%m").unique())
    full_calendar = pd.date_range(
        f"{observed_dates[0]}-01", f"{observed_dates[-1]}-01", freq="MS"
    ).strftime("%Y-%m")
    return {
        "status": "EXPLORATORY_RETROSPECTIVE",
        "source": "CONAB — pesquisa mensal de preços de frete",
        "source_urls": sorted({str(url) for url in frame.source_url}),
        "source_documents": len(review.get("documents", [])),
        "provenance_reviewed_on": review.get("reviewed_on"),
        "unit": "R$/t",
        "observation_unit": (
            "Pesquisa mensal de preços; não equivale a CT-e ou frete contratado"
        ),
        "records": quality["accepted_rows"],
        "rejected_records": len(quality["rejected_rows"]),
        "rejection_reasons": dict(sorted(rejection_reasons.items())),
        "dataset_hash": quality["dataset_hash"],
        "period": [observed_dates[0], observed_dates[-1]],
        "observed_months": observed_dates,
        "missing_months": sorted(set(full_calendar) - set(observed_dates)),
        "distance_range_km": [
            float(frame.distance_km.min()),
            float(frame.distance_km.max()),
        ],
        "routes": route_rows,
        "covered_states": states,
        "product_coverage": "Não coletado na fonte revisada",
        "temporal_frequency": (
            "Mensal e esparsa; competências observadas listadas abaixo"
        ),
        "available_attributes": CATEGORICAL
        + ["distance_km", "date", "freight_per_ton"],
        "unavailable_attributes": [
            "product",
            "packaging",
            "vehicle_type",
            "axle_count",
            "volume_t",
            "publication_timestamp",
        ],
        "forecast_horizons": {
            "daily_days": [],
            "monthly_months": [],
            "status": "UNSUPPORTED",
            "reason": (
                "A base contém apenas 11 competências mensais esparsas, sem data de "
                "publicação. Não sustenta previsões futuras diárias ou mensais."
            ),
        },
    }


def _apply_route_filters(
    frame: pd.DataFrame,
    *,
    origin_city: str | None,
    origin_state: str | None,
    destination_city: str | None,
    destination_state: str | None,
    distance_min: float | None,
    distance_max: float | None,
) -> pd.DataFrame:
    filters = {
        "origin_city": origin_city,
        "origin_state": origin_state,
        "destination_city": destination_city,
        "destination_state": destination_state,
    }
    selected = frame
    for column, value in filters.items():
        if value:
            selected = selected[selected[column] == value]
    if distance_min is not None:
        selected = selected[selected.distance_km >= distance_min]
    if distance_max is not None:
        selected = selected[selected.distance_km <= distance_max]
    return selected


def _metric_values(actual: list[float], predicted: list[float]) -> dict:
    if not actual:
        return {"MAE": None, "RMSE": None, "MAPE": None, "R2": None, "rows": 0}
    calculated = metrics(actual, predicted)
    if len(actual) < 2:
        calculated["R2"] = None
    return {**calculated, "rows": len(actual)}


@lru_cache(maxsize=32)
def _run_cached(
    date_from: str | None,
    date_to: str | None,
    origin_city: str | None,
    origin_state: str | None,
    destination_city: str | None,
    destination_state: str | None,
    distance_min: float | None,
    distance_max: float | None,
) -> str:
    frame, quality = reviewed_frame()
    frame = _apply_route_filters(
        frame,
        origin_city=origin_city,
        origin_state=origin_state,
        destination_city=destination_city,
        destination_state=destination_state,
        distance_min=distance_min,
        distance_max=distance_max,
    )
    if frame.empty:
        return json.dumps(
            {
                "status": "INSUFFICIENT_DATA",
                "reason": "Nenhuma observação corresponde aos filtros selecionados.",
                "dataset_hash": quality["dataset_hash"],
            }
        )

    all_filtered = frame.copy()
    if date_from:
        all_filtered = all_filtered[
            pd.to_datetime(all_filtered.date) >= pd.Timestamp(date_from + "-01")
        ]
    if date_to:
        all_filtered = all_filtered[
            pd.to_datetime(all_filtered.date) <= pd.Timestamp(date_to + "-01")
        ]
    if all_filtered.empty:
        return json.dumps(
            {
                "status": "INSUFFICIENT_DATA",
                "reason": "Não há observações no intervalo selecionado.",
                "dataset_hash": quality["dataset_hash"],
            }
        )

    target_months = sorted(pd.to_datetime(all_filtered.date).unique())
    predictions: list[dict] = []
    folds: list[dict] = []
    warnings_by_model: dict[str, set[str]] = {name: set() for name in MODEL_NAMES}
    for target_month in target_months:
        train_set = frame[pd.to_datetime(frame.date) < target_month].copy()
        test_set = frame[pd.to_datetime(frame.date) == target_month].copy()
        train_months = sorted(pd.to_datetime(train_set.date).unique())
        if len(train_months) < MIN_TRAIN_MONTHS or len(train_set) < MIN_TRAIN_ROWS:
            continue
        if test_set.empty:
            continue
        test_month = pd.Timestamp(target_month)
        train_month_strings = [
            pd.Timestamp(item).strftime("%Y-%m") for item in train_months
        ]
        gaps = max(
            0,
            (test_month.year - pd.Timestamp(train_months[-1]).year) * 12
            + test_month.month
            - pd.Timestamp(train_months[-1]).month
            - 1,
        )
        fold = {
            "target_month": test_month.strftime("%Y-%m"),
            "train_rows": len(train_set),
            "test_rows": len(test_set),
            "train_months": train_month_strings,
            "gap_months_since_last_observation": gaps,
            "routes_in_train": int(train_set.route_key.nunique()),
            "routes_in_test": int(test_set.route_key.nunique()),
            "unseen_routes_in_test": int(
                len(set(test_set.route_key) - set(train_set.route_key))
            ),
        }
        for name, estimator in candidates(CATEGORICAL, NUMERIC).items():
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                estimator.fit(train_set[FEATURES], train_set.freight_per_ton)
            warnings_by_model[name].update(str(item.message) for item in caught)
            values = estimator.predict(test_set[FEATURES])
            for row, value in zip(test_set.to_dict("records"), values, strict=True):
                predicted = float(value)
                actual = float(row["freight_per_ton"])
                predictions.append(
                    {
                        "date": test_month.strftime("%Y-%m"),
                        "route_key": row["route_key"],
                        "origin_city": row["origin_city"],
                        "origin_state": row["origin_state"],
                        "destination_city": row["destination_city"],
                        "destination_state": row["destination_state"],
                        "distance_km": float(row["distance_km"]),
                        "actual": actual,
                        "model": name,
                        "predicted": predicted,
                        "error": predicted - actual,
                        "absolute_error": abs(predicted - actual),
                        "route_seen_in_training": row["route_key"]
                        in set(train_set.route_key),
                        "source_url": row["source_url"],
                    }
                )
        folds.append(fold)

    evaluated_months = sorted({item["target_month"] for item in folds})
    if len(evaluated_months) < 2:
        return json.dumps(
            {
                "status": "INSUFFICIENT_DATA",
                "reason": (
                    "Os filtros deixam menos de duas competências avaliáveis após "
                    f"{MIN_TRAIN_MONTHS} competências e "
                    f"{MIN_TRAIN_ROWS} linhas de treino."
                ),
                "available_months": [
                    pd.Timestamp(item).strftime("%Y-%m")
                    for item in sorted(pd.to_datetime(frame.date).unique())
                ],
                "dataset_hash": quality["dataset_hash"],
            }
        )

    rows_by_model = {}
    for name in MODEL_NAMES:
        rows = [item for item in predictions if item["model"] == name]
        rows_by_model[name] = _metric_values(
            [item["actual"] for item in rows],
            [item["predicted"] for item in rows],
        )
    actual_rows = all_filtered.sort_values(["date", "route_key"])
    values = actual_rows.freight_per_ton.astype(float).to_numpy()
    counts, edges = np.histogram(
        values, bins=min(12, max(4, int(np.sqrt(len(values)))))
    )
    histogram = [
        {
            "from": float(edges[index]),
            "to": float(edges[index + 1]),
            "count": int(count),
        }
        for index, count in enumerate(counts)
    ]
    selected_rows = [
        item for item in predictions if item["date"] in set(evaluated_months)
    ]
    return json.dumps(
        {
            "status": "EXPLORATORY_BACKTEST",
            "experiment_version": "rolling-origin-1",
            "source": "CONAB — pesquisa mensal de preços de frete",
            "unit": "R$/t",
            "dataset_hash": quality["dataset_hash"],
            "date_resolution": "MONTH",
            "publication_time_available": False,
            "training_rule": (
                "Expanding window; somente competências anteriores à observação "
                "avaliada; pré-processamento reajustado em cada treino."
            ),
            "model_selection": (
                "Nenhum vencedor é selecionado com métricas de teste. "
                "Os modelos são comparados descritivamente."
            ),
            "limitations": [
                "Pesquisa mensal CONAB, não viagens, CT-es ou fretes contratados.",
                (
                    "Competências são esparsas; cada dobra prevê a próxima observada, "
                    "com lacunas explicitadas."
                ),
                (
                    "Sem data de publicação/disponibilidade; o teste não simula "
                    "previsão point-in-time."
                ),
                (
                    "Rotas são conhecidas retrospectivamente; erros em rotas "
                    "inéditas não equivalem a operação futura."
                ),
                (
                    "Sem comparação numérica direta com ANTT: faltam categoria, "
                    "eixos e cobertura normativa correspondente na pesquisa."
                ),
                (
                    "Produto, carga, volume, veículo e eixos não existem nesta base "
                    "e não são inferidos."
                ),
                (
                    "Horizontes diários ou futuros de 1 a 24 meses não são "
                    "suportados por esta série."
                ),
                ("Intervalos de incerteza não foram calibrados e não são exibidos."),
            ],
            "filters": {
                "date_from": date_from,
                "date_to": date_to,
                "origin_city": origin_city,
                "origin_state": origin_state,
                "destination_city": destination_city,
                "destination_state": destination_state,
                "distance_min": distance_min,
                "distance_max": distance_max,
            },
            "data_summary": {
                "rows": len(all_filtered),
                "mean": float(values.mean()),
                "median": float(np.median(values)),
                "minimum": float(values.min()),
                "maximum": float(values.max()),
                "period": [
                    pd.to_datetime(all_filtered.date).min().strftime("%Y-%m"),
                    pd.to_datetime(all_filtered.date).max().strftime("%Y-%m"),
                ],
                "observed_months": sorted(
                    pd.to_datetime(all_filtered.date).dt.strftime("%Y-%m").unique()
                ),
                "routes": int(all_filtered.route_key.nunique()),
                "histogram": histogram,
            },
            "folds": folds,
            "metrics": rows_by_model,
            "predictions": selected_rows,
            "fit_warnings": {
                key: sorted(values)
                for key, values in warnings_by_model.items()
                if values
            },
        },
        ensure_ascii=False,
    )


def run_backtest(**filters) -> dict:
    return json.loads(_run_cached(**filters))
