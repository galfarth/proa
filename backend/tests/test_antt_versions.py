"""Offline regression cases independently checked in the official calculator."""

import json
from datetime import date
from decimal import Decimal

import httpx
import pytest
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_intelligence import (
    MANIFEST,
    calculate,
    parameters,
)
from test_intelligence import (
    catalog as manifest_catalog,
)
from test_quotation import world  # noqa: F401

from app.domain.antt.calculator import calculate as evaluate
from app.domain.antt.importing import import_release
from app.domain.antt.update import discover, fetch_official
from app.models.antt import AnttCoefficient, AnttVersion
from app.services.antt import catalog


@pytest.mark.parametrize(
    "table,cargo,axles,distance,total",
    [
        ("A", "Granel sólido", 6, "1000", "8244.11"),
        ("B", "Granel sólido", 9, "2434", "20337.47"),
        ("C", "Carga Geral", 3, "250", "1304.34"),
        ("D", "Granel líquido", 7, "840", "5433.11"),
        ("A", "Carga Geral", 9, "1200", "12197.00"),
    ],
)
def test_official_calculator(table, cargo, axles, distance, total):
    result = calculate(
        parameters(
            table=table, cargo_type=cargo, axle_count=axles, distance_km=distance
        )
    )
    assert result.floor_total == Decimal(total)


def test_return_and_toll():
    result = calculate(
        parameters(
            table="B",
            cargo_type="Conteinerizada",
            axle_count=6,
            distance_km="500",
            return_distance_km="500",
            toll_value="125.30",
        )
    )
    assert result.floor_total == Decimal("4002.14")
    assert result.empty_return_cost == Decimal("3121.70")
    assert result.total_with_additions == Decimal("7249.14")
    assert result.return_CCD == result.CCD


def test_required_context_and_special_cases():
    for change in [
        dict(origin=""),
        dict(destination=""),
        dict(distance_reference=""),
        dict(applicability_confirmed=False),
        dict(table="C", high_performance_confirmed=False),
        dict(cargo_type="Conteinerizada", empty_return_required=False),
        dict(empty_return_required=True),
    ]:
        with pytest.raises(ValidationError):
            parameters(**change)
    assert calculate(parameters(axle_count=8)).effective_axle_count == 7
    for day in ["2026-09-29"]:
        with pytest.raises(ValueError):
            calculate(parameters(operation_date=day))


def test_import_integrity_and_idempotence(world, tmp_path):  # noqa: F811
    with Session(world["engine"]) as db:
        initial = import_release(db, MANIFEST)
        db.commit()
        assert import_release(db, MANIFEST).id == initial.id
        assert db.scalar(select(func.count()).select_from(AnttCoefficient)) == 272
        root = tmp_path / "coefficients"
        root.mkdir()
        (tmp_path / "sources").mkdir()
        source = json.loads(MANIFEST.read_text(encoding="utf-8"))
        raw = MANIFEST.parent.parent / "sources" / source["document"]
        (tmp_path / "sources" / source["document"]).write_bytes(raw.read_bytes())
        for key, value in [
            ("source", "https://example.org/table"),
            ("source_sha256", "0" * 64),
            ("effective_from", "2026-11-01"),
            ("confirmed_through", "2099-01-01"),
        ]:
            candidate = root / "invalid.json"
            candidate.write_text(json.dumps({**source, key: value}))
            with pytest.raises(ValueError):
                import_release(db, candidate)
            db.rollback()
            assert db.scalar(select(func.count()).select_from(AnttCoefficient)) == 272
        source["tables"]["A"][0]["CCD"] = "1.0000"
        candidate.write_text(json.dumps(source))
        with pytest.raises(ValueError, match="Coeficientes"):
            import_release(db, candidate)
        assert catalog(db, date(2026, 10, 16))["version"] == "SUROC-22-2026"
        assert catalog(db, date(2026, 10, 20))["version"] == "SUROC-22-2026"
        assert db.scalar(select(func.count()).select_from(AnttVersion)) == 1


def test_discovery_failure_and_external_redirect():
    with httpx.Client(
        transport=httpx.MockTransport(lambda r: httpx.Response(503))
    ) as client:
        assert discover(client)["status"] == "UPDATE_FAILED"
    with httpx.Client(
        transport=httpx.MockTransport(
            lambda r: httpx.Response(302, headers={"location": "https://example.org"})
        )
    ) as client:
        with pytest.raises(ValueError, match="não autorizada"):
            fetch_official(client, "https://anttlegis.antt.gov.br/")


def test_confirmed_coverage_boundaries():
    data = manifest_catalog()
    data["confirmed_through"] = "2026-10-22"
    for day in ["2026-09-30", "2026-10-18", "2026-10-22"]:
        assert evaluate(parameters(operation_date=day), data).floor_total > 0
    for day in ["2026-09-29", "2026-10-23", "2027-01-01"]:
        with pytest.raises(ValueError):
            evaluate(parameters(operation_date=day), data)


@pytest.mark.parametrize(
    "table,row",
    [
        (table, row)
        for table, rows in manifest_catalog()["tables"].items()
        for row in rows
    ],
)
def test_every_published_coefficient(table, row):
    result = calculate(
        parameters(
            table=table,
            cargo_type=row["cargo_type"],
            axle_count=row["axle_count"],
            distance_km="1000",
        )
    )
    assert result.CCD == Decimal(row["CCD"])
    assert result.CC == Decimal(row["CC"])
    assert result.floor_total == (
        Decimal(row["CCD"]) * 1000 + Decimal(row["CC"])
    ).quantize(Decimal("0.01"))


def test_reference_route_with_explicit_illustrative_classification():
    # The reference image does not identify the date or cargo classification.
    # This is a reproducible example, not a reconstruction of its result.
    result = calculate(
        parameters(
            operation_date="2026-10-08",
            table="A",
            cargo_type="Granel sólido",
            axle_count=7,
            distance_km="1396",
            origin="SC",
            destination="GO",
            toll_value="1143.20",
        )
    )
    assert result.CCD == Decimal("8.2316")
    assert result.CC == Decimal("820.34")
    assert result.minimum_freight == Decimal("12311.65")
    assert result.total_with_additions == Decimal("13454.85")
