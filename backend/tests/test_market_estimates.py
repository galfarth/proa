"""Fixtures exercise guards; real-data training/demo is reported separately."""

import json

import joblib
import pandas as pd
import pytest
import sklearn
from pydantic import ValidationError
from test_auth import app_db, identity, insert_profile  # noqa: F401

from app.ml.market.acquire import page_date, sha256
from app.ml.market.estimators import PreviousMonthRegressor
from app.ml.market.importer import number, period, place
from app.ml.market.schemas import MarketRequest
from app.ml.market.service import catalog, estimate, overview
from app.ml.market.training import (
    FEATURES,
    code_digest,
    next_month,
    samples,
    select_model,
    split,
)
from app.models.user_profile import ProfileType


def source_rows():
    rows = []
    for i, month in enumerate(pd.period_range("2023-01", periods=30, freq="M")):
        for route in [
            "4209102>4208203",
            "4209102>4216602",
            "4209102>4205407",
            "4209102>4218707",
        ]:
            rows.append(
                {
                    "route_id": route,
                    "month": str(month),
                    "origin_id": "4209102",
                    "destination_id": route.split(">")[1],
                    "price_brl_t": 100 + i,
                    "source_distance_km": 100,
                    "published_at": next_month(str(month)) + "-10T10:00:00",
                    "modified_at": None,
                }
            )
    return pd.DataFrame(rows)


def test_lags_use_only_same_route_previous_calendar_month():
    frame = source_rows()
    prepared, report = samples(frame)
    assert report["first_observation_or_gap_excluded"] == 4
    assert set(prepared.lag_month < prepared.month) == {True}
    assert set(prepared.lag_price == prepared.price_brl_t - 1) == {True}
    # Removing a month cannot cause a two-month gap to masquerade as lag-1.
    gap, _ = samples(frame[frame.month != "2024-01"])
    assert "2024-02" not in set(gap.month)
    with pytest.raises(ValueError, match="Duplicate"):
        samples(pd.concat([frame, frame.head(1)]))


def test_availability_excludes_simultaneous_and_late_publications():
    frame = source_rows()
    frame.loc[frame.month == "2024-01", "published_at"] = "2024-03-15T10:00:00"
    prepared, report = samples(frame)
    assert report["availability_excluded"] >= 2
    assert "2024-02" not in set(prepared.month)
    frame = source_rows()
    frame.loc[frame.month == "2024-01", "modified_at"] = "2025-03-15T10:00:00"
    prepared, _ = samples(frame)
    assert "2024-02" not in set(prepared.month)


def test_temporal_split_purges_unavailable_labels_and_keeps_routes_together():
    frame, _ = samples(source_rows())
    parts = split(frame)
    assert parts["train"].month.max() < parts["validation"].month.min()
    assert parts["validation"].month.max() < parts["test"].month.min()
    assert parts["train"].available_at.max() <= parts["validation"].issued_at.min()
    assert parts["validation"].available_at.max() <= parts["test"].issued_at.min()
    assert not set(
        zip(parts["train"].route_id, parts["train"].month, strict=True)
    ) & set(zip(parts["test"].route_id, parts["test"].month, strict=True))
    assert (
        select_model({"BASELINE": {"MAE": 1, "RMSE": 2}, "MLP": {"MAE": 4, "RMSE": 5}})
        == "BASELINE"
    )


def test_importer_never_invents_unknown_places_or_missing_values():
    assert period("set/26") == "2026-09"
    assert period("fev/2025") == "2025-02"
    assert number("1.500,25") == 1500.25
    for value in ["SI", "", "164 2", "nan", "1e3"]:
        with pytest.raises(ValueError):
            number(value)
    registry = {("joinville", "SC"): {"id": "4209102"}}
    assert place("JOINVILLE (SC)", registry) == {"id": "4209102"}
    assert place("JOINVILLE (SC) ITAJAÍ (SC)", registry) is None
    assert place("MIRITITUBA (PA)", registry) is None
    assert (
        page_date(
            '<span class="documentPublished"><span class="value">'
            "27/10/2026 17h28</span>",
            "documentPublished",
        )
        == "2026-10-27T17:28:00"
    )


@pytest.fixture
def bundle(tmp_path):
    directory = tmp_path / "market-test"
    directory.mkdir()
    joblib.dump(PreviousMonthRegressor(), directory / "model.joblib")
    metric = {"MAE": 10, "RMSE": 12, "MAPE": 5, "R2": 0.9, "rows": 3}
    route = {
        "route_id": "4209102>4208203",
        "origin_id": "4209102",
        "origin_city": "Joinville",
        "origin_state": "SC",
        "destination_id": "4208203",
        "destination_city": "Itajaí",
        "destination_state": "SC",
        "reference_month": "2026-09",
        "target_month": "2026-10",
        "reference_available_at": "2026-10-27T17:29:00",
        "last_price_brl_t": 120,
        "reported_distance_km": 100,
        "observations": 20,
        "lagged_samples": 15,
        "source_url": "https://www.gov.br/conab/test-fixture.pdf",
        "source_page": 1,
        "test_metrics": metric,
    }
    card = {
        "status": "MONTHLY_SURVEY_ESTIMATOR",
        "model_version": directory.name,
        "features": FEATURES,
        "code_sha256": code_digest(),
        "sklearn_version": sklearn.__version__,
        "model_sha256": sha256(directory / "model.joblib"),
        "covered_routes": [route],
        "target_month": "2026-10",
        "reference_month": "2026-09",
        "dataset_sha256": "fixture",
        "selected_model": "BASELINE",
        "source": "TEST FIXTURE — not real prices",
        "models": {"BASELINE": {"validation": metric, "test": metric}},
        "limitations": ["Synthetic test fixture only"],
        "records": 20,
        "routes": 1,
        "months": ["2026-09"],
        "serving_refit": "Test fixture",
    }
    (directory / "model-card.json").write_text(json.dumps(card))
    (tmp_path / "market-current.json").write_text(
        json.dumps(
            {
                "version": directory.name,
                "card_sha256": sha256(directory / "model-card.json"),
            }
        )
    )
    return tmp_path


def test_persisted_baseline_loads_from_importable_module(bundle):
    assert catalog(bundle).status == "READY"
    request = MarketRequest(route_id="4209102>4208203", target_month="2026-10")
    result = estimate(request, bundle)
    assert result.status == "ESTIMATED" and result.price_brl_t == 120
    assert not hasattr(result, "freight_total")
    for change in [{"target_month": "2026-11"}, {"route_id": "4209102>4216602"}]:
        response = estimate(request.model_copy(update=change), bundle)
        assert response.status == "OUT_OF_COVERAGE" and response.price_brl_t is None


def test_overview_matches_single_route_estimates(bundle):
    summary = overview(bundle)
    assert summary.status == "READY" and summary.target_month == "2026-10"
    assert [item.price_brl_t for item in summary.estimates] == [120]
    single = estimate(
        MarketRequest(route_id="4209102>4208203", target_month="2026-10"), bundle
    )
    assert summary.estimates[0].price_brl_t == single.price_brl_t
    assert summary.estimates[0].route == single.route


def test_overview_never_deserializes_tampered_artifact(bundle, monkeypatch):
    (bundle / "market-test/model.joblib").write_bytes(b"untrusted pickle")
    monkeypatch.setattr(joblib, "load", lambda *a: pytest.fail("deserialized"))
    result = overview(bundle)
    assert result.status == "UNAVAILABLE" and result.estimates == []


def test_integrity_checked_before_deserializing(bundle, monkeypatch):
    (bundle / "market-test/model.joblib").write_bytes(b"untrusted pickle")

    def forbidden(*args):
        pytest.fail("Never deserialize a tampered artifact")

    monkeypatch.setattr(joblib, "load", forbidden)
    assert catalog(bundle).status == "UNAVAILABLE"
    assert (
        estimate(
            MarketRequest(route_id="4209102>4208203", target_month="2026-10"), bundle
        ).status
        == "UNAVAILABLE"
    )
    (bundle / "market-current.json").write_text(
        json.dumps({"version": "../../untrusted", "card_sha256": "x"})
    )
    assert catalog(bundle).status == "UNAVAILABLE"


def test_contract_rejects_operational_fields_and_invalid_months():
    for extra in [
        {"volume_t": 50},
        {"company_id": "x"},
        {"product": "KCL"},
        {"target_month": "2026-13"},
    ]:
        with pytest.raises(ValidationError):
            MarketRequest.model_validate(
                {"route_id": "4209102>4208203", "target_month": "2026-10", **extra}
            )


def test_api_requires_auth_and_shipper_profile(app_db, identity, bundle, monkeypatch):  # noqa: F811
    from app.api.routes import intelligence

    monkeypatch.setattr(intelligence, "market_catalog", lambda: catalog(bundle))
    monkeypatch.setattr(
        intelligence, "market_estimate", lambda body: estimate(body, bundle)
    )
    monkeypatch.setattr(intelligence, "market_overview", lambda: overview(bundle))
    client, engine = app_db
    path = "/api/v1/intelligence/market-estimates"
    assert client.get(path + "/catalog").status_code == 401
    assert client.get(path + "/overview").status_code == 401
    carrier = insert_profile(engine, profile_type=ProfileType.CARRIER)
    assert (
        client.get(
            path + "/overview",
            headers={"Authorization": "Bearer " + identity(carrier)},
        ).status_code
        == 403
    )
    for profile in ProfileType:
        subject = insert_profile(engine, profile_type=profile)
        headers = {"Authorization": "Bearer " + identity(subject)}
        response = client.post(
            path,
            headers=headers,
            json={"route_id": "4209102>4208203", "target_month": "2026-10"},
        )
        assert response.status_code == (200 if profile == ProfileType.SHIPPER else 403)
        if profile == ProfileType.SHIPPER:
            assert response.json()["price_brl_t"] == 120
            assert (
                client.post(
                    path,
                    headers=headers,
                    json={
                        "route_id": "4209102>4208203",
                        "target_month": "2026-10",
                        "company_id": "untrusted",
                    },
                ).status_code
                == 422
            )


def test_real_artifact_if_installed_uses_only_covered_domain():
    """Optional real-data smoke; skips explicitly on clean clones before training."""
    data = catalog()
    if data.status != "READY":
        pytest.skip("Install the real CONAB artifact to run this integration check")
    route = data.routes[0]
    result = estimate(
        MarketRequest(route_id=route.route_id, target_month=route.target_month)
    )
    assert result.status == "ESTIMATED" and result.price_brl_t > 0
    assert result.dataset_version == data.dataset_version
    assert result.source.startswith("CONAB")


def test_original_pdf_grid_regression_when_sources_installed():
    from app.ml.market.acquire import DEFAULT
    from app.ml.market.importer import extract_document, registry_from

    manifest_path = DEFAULT / "sources.json"
    if not manifest_path.exists():
        pytest.skip("Public PDF originals are not installed")
    manifest = json.loads(manifest_path.read_text())
    source = next(
        d
        for d in manifest["documents"]
        if d["file"] == "boletim-logistico-dezembro-2025.pdf"
    )
    registry = registry_from(DEFAULT / manifest["municipalities"]["file"])
    accepted, excluded = extract_document(DEFAULT / source["file"], source, registry)
    # Printed Brasília/DF -> Araguari/MG, nov/25, page 4 of the original.
    row = next(
        r
        for r in accepted
        if r["origin_city"] == "Brasília"
        and r["destination_city"] == "Araguari"
        and r["month"] == "2025-11"
    )
    assert row["price_brl_t"] == 123.33 and row["source_distance_km"] == 392
    # GO's broken origin/KM grid must not produce false Cristalina/Bom Jesus rows.
    assert not any(r["source_page"] == 5 for r in accepted)
    assert any(
        r["page"] == 5 and r["reason"] == "AMBIGUOUS_TABLE_GRID" for r in excluded
    )


def test_bundled_public_artifact_and_historical_sources_work_offline(monkeypatch):
    from app.ml.evaluation import interactive_backtest
    from app.ml.market.acquire import sha256
    from app.ml.market.service import BUNDLED, load

    assert catalog(BUNDLED).status == "READY"
    card, model = load(BUNDLED)
    monthly = BUNDLED.parent / "monthly-survey" / card["dataset_sha256"]
    assert sha256(monthly / "survey.csv") == card["dataset_sha256"]
    assert (
        sha256(model.parent / "test-predictions.csv") == card["test_predictions_sha256"]
    )
    legacy = BUNDLED.parent / "conab-reviewed"
    monkeypatch.setattr(
        interactive_backtest, "DATASET", legacy / "fretes_historicos.csv"
    )
    monkeypatch.setattr(
        interactive_backtest, "MUNICIPALITIES", legacy / "ibge_municipalities.json"
    )
    monkeypatch.setattr(
        interactive_backtest, "SOURCE_REVIEW", legacy / "source-review.json"
    )
    frame, quality = interactive_backtest.reviewed_frame()
    assert len(frame) == 846
    assert quality["observation_unit"] == "MONTHLY_PRICE_SURVEY"


def test_november_2026_layout_regression_when_sources_installed():
    """Nov/2026 renamed the unit to "R$ / tonelada" and merged footnotes into
    the grid; both used to drop every table of the bulletin."""
    from app.ml.market.acquire import DEFAULT
    from app.ml.market.importer import extract_document, registry_from

    manifest_path = DEFAULT / "sources.json"
    if not manifest_path.exists():
        pytest.skip("Public PDF originals are not installed")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    source = next(
        (
            d
            for d in manifest["documents"]
            if d["file"] == "boletim-logistico-novembro-2026.pdf"
        ),
        None,
    )
    if source is None:
        pytest.skip("Nov/2026 bulletin not installed")
    registry = registry_from(DEFAULT / manifest["municipalities"]["file"])
    accepted, _ = extract_document(DEFAULT / source["file"], source, registry)
    # Printed Brasília (DF) -> Araguari (MG), Out/26, page 14 of the original.
    row = next(
        r
        for r in accepted
        if r["origin_city"] == "Brasília"
        and r["destination_city"] == "Araguari"
        and r["month"] == "2026-10"
    )
    assert row["price_brl_t"] == 173.7 and row["source_distance_km"] == 392
    assert row["source_page"] == 14
