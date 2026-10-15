from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.dependencies.auth import get_current_profile
from app.domain.antt.calculator import calculate, catalog
from app.domain.antt.schemas import FloorRequest
from app.main import create_app
from app.ml.evaluation.metrics import metrics
from app.ml.prediction.service import status
from app.ml.preprocessing.dataset import temporal_split
from app.ml.training.train import candidates, train
from app.models.user_profile import ProfileType


def parameters(**overrides):
    return FloorRequest(
        **{
            **dict(
                table="A",
                cargo_type="Granel sólido",
                axle_count=6,
                distance_km="1000",
                operation_date="2026-10-08",
                vehicle_type="Carreta",
                classification_confirmed=True,
                distance_source="MANUAL_CONFIRMED",
            ),
            **overrides,
        }
    )


def test_official_coefficients_and_decimal():
    data = catalog()
    assert {k: len(v) for k, v in data["tables"].items()} == {
        "A": 78,
        "B": 58,
        "C": 78,
        "D": 58,
    }
    assert data["diesel_reference_price"] == "7.33"
    result = calculate(parameters())
    assert result.CCD == Decimal("7.5641") and result.CC == Decimal("680.01")
    assert result.floor_total == Decimal("8244.11")
    assert calculate(parameters(table="B")).floor_total == Decimal("7395.29")
    assert calculate(parameters(table="C")).floor_total == Decimal("6735.81")
    assert calculate(parameters(table="D")).floor_total == Decimal("6108.31")
    for table, rows in data["tables"].items():
        assert len({(r["cargo_type"], r["axle_count"]) for r in rows}) == len(rows)
        for row in rows:
            actual = calculate(
                parameters(
                    table=table,
                    cargo_type=row["cargo_type"],
                    axle_count=row["axle_count"],
                    distance_km="0.125",
                )
            )
            assert actual.displacement_cost == Decimal(row["CCD"]) * Decimal("0.125")


def test_unavailable_combination_date_and_invalid_input():
    with pytest.raises(ValueError):
        calculate(parameters(table="B", axle_count=2))
    with pytest.raises(ValueError):
        calculate(parameters(operation_date="2026-09-29"))
    for overrides in [
        {"distance_km": 0},
        {"distance_km": "NaN"},
        {"classification_confirmed": False},
    ]:
        with pytest.raises(ValidationError):
            parameters(**overrides)


def test_temporal_split_keeps_dates_together():
    frame = pd.DataFrame(
        {"date": [date(2026, 1, 1) + timedelta(days=i // 3) for i in range(60)]}
    )
    a, b, c = temporal_split(frame)
    assert a.date.max() < b.date.min() and b.date.max() < c.date.min()
    with pytest.raises(ValueError):
        temporal_split(frame.head(10))


def test_candidates_metrics_and_no_fake_training(tmp_path):
    assert set(candidates()) == {"BASELINE", "RLM", "SVR", "MLP"}
    assert metrics([10, 20], [12, 18])["MAE"] == 2
    assert metrics([10, 20], [12, 18])["MAPE"] == pytest.approx(15)
    assert train(tmp_path / "missing.csv", tmp_path)["status"] == "MODEL_NOT_TRAINED"
    assert status(tmp_path)["status"] == "MODEL_NOT_TRAINED"
    assert not list(tmp_path.iterdir())


def test_intelligence_api_authorization():
    app = create_app()
    profile = SimpleNamespace(profile_type=ProfileType.SHIPPER)
    app.dependency_overrides[get_current_profile] = lambda: profile
    with TestClient(app) as client:
        assert client.get("/api/v1/intelligence/antt/coefficients").status_code == 200
        response = client.post(
            "/api/v1/intelligence/antt/calculate",
            json=parameters().model_dump(mode="json"),
        )
        assert response.json()["floor_total"] == "8244.11"
        profile.profile_type = ProfileType.CARRIER
        assert client.get("/api/v1/intelligence/antt/coefficients").status_code == 403
        assert client.get("/api/v1/intelligence/predictions/status").status_code == 403


def test_floor_needs_no_commercial_vehicle_or_product():
    payload = parameters().model_dump()
    payload.pop("vehicle_type")
    result = calculate(FloorRequest.model_validate(payload))
    assert result.floor_total == Decimal("8244.11")
    assert result.parameters.vehicle_type == ""
