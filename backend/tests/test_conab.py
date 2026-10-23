import json

import pandas as pd
import pytest

from app.ml.prediction.service import status
from app.ml.preprocessing.conab import CATEGORICAL, NUMERIC, load_survey
from app.ml.training.conab_exploration import run
from app.ml.training.train import candidates


@pytest.fixture
def survey(tmp_path):
    places = tmp_path / "municipalities.json"
    places.write_text(
        json.dumps(
            [
                {
                    "nome": "Joinville",
                    "microrregiao": {"mesorregiao": {"UF": {"sigla": "SC"}}},
                },
                {
                    "nome": "Itajaí",
                    "microrregiao": {"mesorregiao": {"UF": {"sigla": "SC"}}},
                },
            ]
        )
    )
    row = dict(
        observation_date="2025-01-01",
        year=2025,
        month=1,
        quarter=1,
        origin_city="Joinville",
        origin_state="SC",
        destination_city="Itajaí",
        destination_state="SC",
        distance_km=100,
        freight_per_ton_brl=70,
        value_unit="BRL_PER_TON",
        route_key="Joinville/SC->Itajaí/SC",
        source="CONAB",
        source_url="https://www.gov.br/conab/example.pdf",
    )
    path = tmp_path / "survey.csv"
    return path, places, row


def test_survey_does_not_invent_operational_features(survey):
    path, places, row = survey
    pd.DataFrame([row]).to_csv(path, index=False)
    frame, report = load_survey(path, places)
    assert report["accepted_rows"] == 1
    assert report["observation_unit"] == "MONTHLY_PRICE_SURVEY"
    assert "volume_t" not in frame and "vehicle_type" not in frame
    assert frame.freight_per_ton.iloc[0] == 70


@pytest.mark.parametrize(
    "change,reason",
    [
        ({"destination_city": "Unknown"}, "UNRESOLVED_DESTINATION_MUNICIPALITY"),
        ({"month": 2}, "INCONSISTENT_PERIOD"),
        ({"observation_date": "not-a-date"}, "INVALID_TYPE"),
        ({"distance_km": -1}, "INVALID_RANGE"),
        ({"freight_per_ton_brl": float("inf")}, "INVALID_RANGE"),
        ({"observation_date": "2025-01-12"}, "INVALID_MONTH"),
        ({"source_url": "https://example.org/conab/x.pdf"}, "UNTRUSTED_SOURCE"),
    ],
)
def test_invalid_survey_rows_retain_traceability(survey, change, reason):
    path, places, row = survey
    pd.DataFrame([{**row, **change}]).to_csv(path, index=False)
    frame, report = load_survey(path, places)
    assert frame.empty
    assert reason in report["rejected_rows"][0]["reasons"]
    assert report["rejected_rows"][0]["csv_line"] == 2


def test_duplicate_route_month_and_unreviewed_training(survey, tmp_path):
    path, places, row = survey
    pd.DataFrame([row, row]).to_csv(path, index=False)
    frame, report = load_survey(path, places)
    assert len(frame) == 1
    assert "DUPLICATE_ROUTE_MONTH" in report["rejected_rows"][0]["reasons"]
    review = tmp_path / "review.json"
    review.write_text(json.dumps({"dataset_hash": "wrong", "samples_verified": []}))
    with pytest.raises(ValueError, match="Source review"):
        run(path, places, review, tmp_path / "artifacts")
    assert status(tmp_path)["status"] == "MODEL_NOT_TRAINED"


def test_shared_candidates_use_only_survey_columns():
    models = candidates(CATEGORICAL, NUMERIC)
    assert set(models) == {"BASELINE", "RLM", "SVR", "MLP"}
    for model in models.values():
        columns = model.named_steps["preprocessing"].transformers
        assert columns[0][2] == NUMERIC
        assert columns[1][2] == CATEGORICAL


def test_exploratory_inference_missing_input_falls_back(tmp_path):
    from app.ml.training.conab_exploration import smoke_predict

    (tmp_path / "model-card.json").write_text(json.dumps({"features": ["distance_km"]}))
    assert smoke_predict(tmp_path, {}) == {"status": "INSUFFICIENT_DATA"}


def test_reviewed_source_diagnostic_identifies_missing_files(monkeypatch, tmp_path):
    from app.ml.evaluation import interactive_backtest

    monkeypatch.setattr(
        interactive_backtest, "DATASET", tmp_path / "fretes_historicos.csv"
    )
    monkeypatch.setattr(
        interactive_backtest, "MUNICIPALITIES", tmp_path / "ibge_municipalities.json"
    )
    monkeypatch.setattr(interactive_backtest, "SOURCE_REVIEW", tmp_path / "review.json")
    result = interactive_backtest.source_status()
    assert result["status"] == "MISSING_FILES"
    assert set(result["missing"]) == {"CONAB", "IBGE", "REVIEW"}


def test_experiment_registry_reads_only_exploratory_cards(tmp_path, monkeypatch):
    import json

    from app.ml.evaluation import experiment_registry

    monkeypatch.setattr(experiment_registry, "ARTIFACTS", tmp_path)
    run = tmp_path / "run-1"
    run.mkdir()
    (run / "model-card.json").write_text(
        json.dumps(
            {
                "status": "EXPLORATORY_ONLY",
                "model_version": "run-1",
                "models": {"RLM": {"test": {"MAE": 2}}},
            }
        ),
        encoding="utf-8",
    )
    assert experiment_registry.list_experiments()[0]["model_version"] == "run-1"
