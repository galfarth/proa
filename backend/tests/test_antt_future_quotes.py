"""Future planning uses real published coefficients without certifying future law."""

from datetime import date
from uuid import UUID

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_intelligence import MANIFEST, parameters
from test_intelligence import catalog as manifest
from test_quotation import world  # noqa: F401

from app.domain.antt.calculator import calculate
from app.domain.antt.importing import import_release
from app.models.antt import AnttCalculation, AnttVersion
from app.services.antt import catalog


@pytest.mark.parametrize("day", ["2026-10-29", "2026-11-30", "2027-01-15"])
def test_future_quote_keeps_coefficients_and_confirmation_date(day):
    data = manifest()
    with pytest.raises(ValueError):
        calculate(parameters(operation_date=day), data)
    result = calculate(parameters(operation_date=day, purpose="QUOTE_SIMULATION"), data)
    assert str(result.floor_total) == "8244.11"
    assert result.requires_revalidation is True
    assert result.reference_date == date.fromisoformat(data["confirmed_through"])
    assert result.confirmed_through.isoformat() == data["confirmed_through"]
    assert "não comprova" in result.validity_note
    assert result.coefficients_sha256 == data["coefficients_sha256"]


def test_quote_mode_preserves_known_validity_boundaries():
    data = {**manifest(), "effective_until": "2026-11-30"}
    for day in ["2026-09-29", "2026-12-01"]:
        with pytest.raises(ValueError):
            calculate(parameters(operation_date=day, purpose="QUOTE_SIMULATION"), data)
    result = calculate(parameters(purpose="QUOTE_SIMULATION"), data)
    assert not result.requires_revalidation
    assert result.reference_date == result.parameters.operation_date


def test_future_quote_api_snapshot_curves_commercial_and_tenant_scope(world):  # noqa: F811
    with Session(world["engine"]) as db:
        import_release(db, MANIFEST)
        db.commit()
    client, shipper = world["client"], world["shipper"]
    headers = shipper["headers"]
    scope = {key: shipper[key] for key in ["company_id", "branch_id"]}
    future = {"operation_date": "2027-01-15", "purpose": "QUOTE_SIMULATION"}
    base = "/api/v1/intelligence/antt"
    assert (
        client.get(
            f"{base}/coefficients",
            params={"operation_date": future["operation_date"]},
            headers=headers,
        ).status_code
        == 422
    )
    release = client.get(f"{base}/coefficients", params=future, headers=headers)
    assert release.status_code == 200, release.text
    assert release.json()["requires_revalidation"]
    assert release.json()["confirmed_through"] == manifest()["confirmed_through"]
    response = client.post(
        f"{base}/calculate",
        headers=headers,
        json={**parameters(**future).model_dump(mode="json"), **scope},
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["floor_total"] == "8244.11"
    assert result["parameters"]["purpose"] == "QUOTE_SIMULATION"
    assert result["requires_revalidation"]
    for resource in ["distance-curve", "category-curve"]:
        payload = {
            **future,
            "cargo_type": "Granel sólido",
            "axle_count": 6,
            "distances_km": [500, 1000],
        }
        if resource == "distance-curve":
            payload["table"] = "A"
        curve = client.post(f"{base}/{resource}", headers=headers, json=payload)
        assert curve.status_code == 200, curve.text
        assert curve.json()["requires_revalidation"]
        assert curve.json()["reference_date"] == result["reference_date"]
    commercial = {
        **scope,
        "calculation_id": result["calculation_id"],
        "radius_km": 0,
        "weight_t": 30,
        "icms_percent": 12,
        "margin_percent": 5,
    }
    quote = client.post(f"{base}/commercial", headers=headers, json=commercial)
    assert quote.status_code == 200, quote.text
    assert quote.json()["requires_revalidation"]
    assert quote.json()["validity_note"] == result["validity_note"]
    assert (
        client.post(
            f"{base}/commercial",
            headers=world["other_shipper"]["headers"],
            json=commercial,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"{base}/calculate",
            headers=world["carrier"]["headers"],
            json={**parameters(**future).model_dump(mode="json"), **scope},
        ).status_code
        == 403
    )
    history = client.get(f"{base}/history", params=scope, headers=headers).json()
    assert next(
        row for row in history if row["calculation_id"] == result["calculation_id"]
    )["requires_revalidation"]
    with Session(world["engine"]) as db:
        saved = db.get(AnttCalculation, UUID(result["calculation_id"]))
        assert saved.snapshot["validity_note"] == result["validity_note"]
        # A known end of validity cannot be bypassed by requesting a quote.
        version = db.get(AnttVersion, saved.version_id)
        version.effective_until = date(2026, 11, 30)
        db.commit()
        with pytest.raises(HTTPException) as exc:
            catalog(db, date(2027, 1, 15), "QUOTE_SIMULATION")
        assert exc.value.status_code == 422
        assert db.get(AnttCalculation, saved.id).snapshot == result


def test_catalog_never_falls_back_to_superseded_release(world):  # noqa: F811
    # Synthetic successor metadata tests selection only, never a published release.
    with Session(world["engine"]) as db:
        current = import_release(db, MANIFEST)
        current.confirmed_through = date(2026, 12, 31)
        successor = AnttVersion(
            code="TEST-SUCCESSOR",
            regulation="Synthetic test metadata",
            act_type=current.act_type,
            act_number="TEST",
            publication_date=date(2026, 10, 31),
            effective_from=date(2026, 11, 1),
            effective_until=date(2026, 11, 30),
            confirmed_through=date(2026, 11, 15),
            currency=current.currency,
            source=current.source,
            source_sha256=current.source_sha256,
            coefficients_sha256=current.coefficients_sha256,
            evidence={},
            diesel_reference_price=current.diesel_reference_price,
        )
        db.add(successor)
        db.commit()
        assert catalog(db, date(2026, 10, 31))["version"] == current.code
        for day in [date(2026, 11, 20), date(2026, 12, 1)]:
            with pytest.raises(HTTPException):
                catalog(db, day)
        assert (
            catalog(db, date(2026, 11, 20), "QUOTE_SIMULATION")["version"]
            == successor.code
        )
        with pytest.raises(HTTPException):
            catalog(db, date(2026, 12, 1), "QUOTE_SIMULATION")
