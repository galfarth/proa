import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pandas as pd
import pytest
from pydantic import ValidationError
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401

from app.domain.antt.calculator import calculate as evaluate
from app.domain.antt.importing import digest, import_release
from app.domain.antt.schemas import FloorRequest
from app.ml.evaluation.metrics import metrics
from app.ml.prediction.service import status
from app.ml.preprocessing.dataset import temporal_split
from app.ml.training.train import candidates, train

MANIFEST = Path(__file__).parents[1] / "app/domain/antt/coefficients/2026-09-30.json"


def catalog():
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    data["coefficients_sha256"] = digest(data["tables"])
    return data


def calculate(request):
    return evaluate(request, catalog())


def parameters(**overrides):
    selected_table = overrides.get("table", "A")
    return FloorRequest(
        **{
            **dict(
                table="A",
                contracted_vehicle_unit=(
                    "TRACTOR" if selected_table in {"B", "D"} else "COMPOSITION"
                ),
                operation_mode=(
                    "HIGH_PERFORMANCE"
                    if selected_table in {"C", "D"}
                    else "CONVENTIONAL"
                ),
                cargo_type="Granel sólido",
                axle_count=6,
                distance_km="1000",
                operation_date="2026-10-08",
                vehicle_type="Carreta",
                classification_confirmed=True,
                distance_source="MANUAL_CONFIRMED",
                origin="Joinville/SC",
                destination="Sorriso/MT",
                distance_reference="Roteiro rodoviário conferido",
                applicability_confirmed=True,
                high_performance_confirmed=True,
                empty_return_required="conteiner"
                in overrides.get("cargo_type", "").lower(),
                return_reason="CONTAINER"
                if "conteiner" in overrides.get("cargo_type", "").lower()
                else "NONE",
                return_distance_km="1000"
                if "conteiner" in overrides.get("cargo_type", "").lower()
                else None,
                toll_value="0",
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
        {"table": "A", "contracted_vehicle_unit": "TRACTOR"},
    ]:
        with pytest.raises(ValidationError):
            parameters(**overrides)
    payload = parameters().model_dump()
    payload.pop("toll_value")
    with pytest.raises(ValidationError):
        FloorRequest(**payload)
    payload = parameters().model_dump()
    payload.pop("return_distance_km")
    with pytest.raises(ValidationError):
        FloorRequest(**payload)


def test_toll_is_added_to_operation_total_but_excluded_from_minimum_floor():
    result = calculate(parameters(toll_value="125.30"))
    assert result.minimum_freight == result.floor_total
    assert result.total_with_additions == result.minimum_freight + Decimal("125.30")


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


def test_intelligence_api_authorization(world):  # noqa: F811
    with Session(world["engine"]) as db:
        import_release(db, MANIFEST)
        db.commit()
    client = world["client"]
    shipper = world["shipper"]
    prediction_status = client.get(
        "/api/v1/intelligence/predictions/status", headers=shipper["headers"]
    )
    assert prediction_status.status_code == 200
    status_payload = prediction_status.json()
    experiment = status_payload["experimental_evaluation"]
    assert status_payload["status"] == "MODEL_NOT_TRAINED"
    assert experiment["status"] == "EXPLORATORY_RETROSPECTIVE"
    assert experiment["records"] == {"input": 868, "used": 846, "rejected": 22}
    assert experiment["models"]["RLM"]["test"]["MAE"] == 26.82
    assert (
        experiment["antt_comparison"]["status"] == "NOT_COMPARABLE_FOR_THIS_EXPERIMENT"
    )
    assert "freight_per_ton" not in status_payload
    assert (
        client.get(
            "/api/v1/intelligence/predictions/status",
            headers=world["carrier"]["headers"],
        ).status_code
        == 403
    )
    experiment_catalog = client.get(
        "/api/v1/intelligence/experiments/catalog", headers=shipper["headers"]
    )
    assert experiment_catalog.status_code == 200
    catalog_data = experiment_catalog.json()
    assert catalog_data["records"] == 846 and catalog_data["rejected_records"] == 22
    assert catalog_data["provenance_reviewed_on"] == "2026-10-19"
    assert catalog_data["observation_unit"].startswith("Pesquisa mensal")
    assert catalog_data["covered_states"]
    assert all("www.gov.br/conab/" in url for url in catalog_data["source_urls"])
    assert sum(route["observations"] for route in catalog_data["routes"]) == 846
    scope = {k: shipper[k] for k in ["company_id", "branch_id"]}
    assert (
        client.get(
            "/api/v1/intelligence/antt/coefficients", headers=shipper["headers"]
        ).status_code
        == 200
    )
    versions = client.get(
        "/api/v1/intelligence/antt/versions", headers=shipper["headers"]
    )
    assert versions.status_code == 200
    assert versions.json()[0]["coefficient_count"] == 272
    assert versions.json()[0]["coefficients_sha256"]
    curve = client.post(
        "/api/v1/intelligence/antt/distance-curve",
        headers=shipper["headers"],
        json={
            "operation_date": "2026-10-08",
            "table": "A",
            "cargo_type": "Granel sólido",
            "axle_count": 6,
            "distances_km": ["840", "1000"],
        },
    )
    assert curve.status_code == 200, curve.text
    assert [item["base_floor"] for item in curve.json()["points"]] == [
        "7033.85",
        "8244.11",
    ]
    category_curve = client.post(
        "/api/v1/intelligence/antt/category-curve",
        headers=shipper["headers"],
        json={
            "operation_date": "2026-10-08",
            "cargo_type": "Granel sólido",
            "axle_count": 6,
            "distances_km": [840, 1000],
        },
    )
    assert category_curve.status_code == 200, category_curve.text
    assert set(category_curve.json()["series"]) == {"A", "B"}
    assert category_curve.json()["excluded_categories"] == ["C", "D"]
    assert "alto desempenho" in category_curve.json()["exclusion_reasons"]["C"]
    performance_curve = client.post(
        "/api/v1/intelligence/antt/category-curve",
        headers=shipper["headers"],
        json={
            "operation_date": "2026-10-08",
            "cargo_type": "Granel sólido",
            "axle_count": 6,
            "distances_km": [840, 1000],
            "high_performance_confirmed": True,
        },
    )
    assert performance_curve.status_code == 200
    assert set(performance_curve.json()["series"]) == set("ABCD")
    requires_high_performance = client.post(
        "/api/v1/intelligence/antt/distance-curve",
        headers=shipper["headers"],
        json={
            "operation_date": "2026-10-08",
            "table": "C",
            "cargo_type": catalog()["tables"]["C"][0]["cargo_type"],
            "axle_count": catalog()["tables"]["C"][0]["axle_count"],
            "distances_km": [840, 1000],
        },
    )
    assert requires_high_performance.status_code == 422
    response = client.post(
        "/api/v1/intelligence/antt/calculate",
        headers=shipper["headers"],
        json={**parameters().model_dump(mode="json"), **scope},
    )
    assert response.status_code == 200, response.text
    assert response.json()["floor_total"] == "8244.11"
    missing_toll_confirmation = parameters().model_dump(mode="json")
    missing_toll_confirmation.pop("toll_value")
    assert (
        client.post(
            "/api/v1/intelligence/antt/calculate",
            headers=shipper["headers"],
            json={**missing_toll_confirmation, **scope},
        ).status_code
        == 422
    )
    from uuid import UUID

    from app.models.master_data import Route

    with Session(world["engine"]) as db:
        route = Route(
            company_id=UUID(shipper["company_id"]),
            created_by=shipper["profile_id"],
            code="TEST-ANTT",
            name="Rota de teste",
            distance_km=Decimal("1000"),
            origin_location_id=UUID(shipper["catalog_ids"]["origin_location_id"]),
            destination_location_id=UUID(
                shipper["catalog_ids"]["destination_location_id"]
            ),
        )
        db.add(route)
        db.commit()
        route_id = str(route.id)
    route_payload = {
        **parameters(
            distance_source="CONFIRMED_ROUTE",
            origin="São Francisco do Sul/SC",
            destination="Campo Verde/MT",
        ).model_dump(mode="json"),
        **scope,
        "route_id": route_id,
    }
    assert (
        client.post(
            "/api/v1/intelligence/antt/calculate",
            headers=shipper["headers"],
            json=route_payload,
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/intelligence/antt/calculate",
            headers=shipper["headers"],
            json={**route_payload, "distance_km": "999"},
        ).status_code
        == 422
    )
    forged = client.post(
        "/api/v1/intelligence/antt/calculate",
        headers=shipper["headers"],
        json={
            **parameters(distance_source="CONFIRMED_ROUTE").model_dump(mode="json"),
            **scope,
            "route_id": "00000000-0000-0000-0000-000000000001",
        },
    )
    assert forged.status_code == 422
    denied = client.post(
        "/api/v1/intelligence/antt/calculate",
        headers=world["other_shipper"]["headers"],
        json={**parameters().model_dump(mode="json"), **scope},
    )
    assert denied.status_code == 403
    history = client.get(
        "/api/v1/intelligence/antt/history", params=scope, headers=shipper["headers"]
    ).json()
    assert response.json()["calculation_id"] in [
        row["calculation_id"] for row in history
    ]
    assert (
        client.get(
            "/api/v1/intelligence/antt/history",
            params=scope,
            headers=world["other_shipper"]["headers"],
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/intelligence/antt/coefficients",
            headers=world["carrier"]["headers"],
        ).status_code
        == 403
    )


def test_reviewed_experiment_backtest_is_dynamic_and_shipper_only(world):  # noqa: F811
    client = world["client"]
    shipper = world["shipper"]
    catalog = client.get(
        "/api/v1/intelligence/experiments/catalog", headers=shipper["headers"]
    )
    assert catalog.status_code == 200
    catalog_data = catalog.json()
    assert catalog_data["records"] == 846
    assert catalog_data["period"] == ["2023-11", "2026-08"]
    assert catalog_data["forecast_horizons"]["status"] == "UNSUPPORTED"
    assert "volume_t" in catalog_data["unavailable_attributes"]

    response = client.get(
        "/api/v1/intelligence/experiments/backtest", headers=shipper["headers"]
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["status"] == "EXPLORATORY_BACKTEST"
    assert result["experiment_version"] == "rolling-origin-1"
    assert result["publication_time_available"] is False
    assert len(result["folds"]) >= 2
    assert set(result["metrics"]) == {"RLM", "SVR", "MLP", "BASELINE"}
    assert result["metrics"]["RLM"]["rows"] > 0
    assert result["data_summary"]["mean"] > 0
    assert result["data_summary"]["minimum"] <= result["data_summary"]["maximum"]
    for fold in result["folds"]:
        assert fold["train_months"][-1] < fold["target_month"]
    assert result["predictions"]
    assert all(
        row["source_url"].startswith("https://www.gov.br/conab/")
        for row in result["predictions"]
    )
    distance_filtered = client.get(
        "/api/v1/intelligence/experiments/backtest?distance_min=1000",
        headers=shipper["headers"],
    )
    assert distance_filtered.status_code == 200
    filtered = distance_filtered.json()
    assert filtered["data_summary"]["rows"] < result["data_summary"]["rows"]
    assert all(row["distance_km"] >= 1000 for row in filtered["predictions"])

    assert (
        client.get(
            "/api/v1/intelligence/experiments/backtest",
            headers=world["carrier"]["headers"],
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/intelligence/experiments/backtest",
            headers=world["other_shipper"]["headers"],
        ).status_code
        == 200
    )


def test_demand_floor_reference_per_vehicle_and_total(world):  # noqa: F811
    from app.models.master_data import VehicleType

    with Session(world["engine"]) as db:
        import_release(db, MANIFEST)
        vehicle = VehicleType(
            code="VTP-LS6",
            name="Carreta LS 6 eixos",
            category="COMBINATION",
            axle_count=6,
        )
        db.add(vehicle)
        db.commit()
        vehicle_id = str(vehicle.id)
    body = {
        "operation_date": "2026-10-08",
        "cargo_type": "Granel sólido",
        "vehicle_type_id": vehicle_id,
        "distance_km": "840",
        "volume_t": "100",
    }
    url = "/api/v1/intelligence/antt/demand-reference"
    result = world["client"].post(url, headers=world["shipper"]["headers"], json=body)
    assert result.status_code == 200, result.text
    data = result.json()
    # Same base formula as the distance curve: 840 km x CCD + CC, 6 axles.
    assert data["per_vehicle"] == "7033.85" and data["axle_count"] == 6
    # Typical payload of a 6-axle combination (32 t): 100 t need 4 vehicles.
    assert (data["payload_t"], data["payload_source"], data["vehicles"]) == (
        "32",
        "TYPICAL",
        4,
    )
    assert data["total"] == "28135.40" and data["per_ton"] == "281.35"
    stated = (
        world["client"]
        .post(
            url,
            headers=world["shipper"]["headers"],
            json={**body, "minimum_capacity_t": "35"},
        )
        .json()
    )
    # 35 t is plausible for 6 axles (8 to 39 t): 100 t need 3 vehicles.
    assert (stated["payload_source"], stated["vehicles"]) == ("DEMAND_MINIMUM", 3)
    assert (
        world["client"]
        .post(url, headers=world["carrier"]["headers"], json=body)
        .status_code
        == 403
    )
