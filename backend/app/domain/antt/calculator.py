"""Versioned regulatory coefficients; monetary calculations never use float."""

import json
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from .schemas import FloorRequest, FloorResult

COEFFICIENTS = Path(__file__).parent / "coefficients"


def catalog():
    return json.loads((COEFFICIENTS / "2026-09-30.json").read_text())


def calculate(request: FloorRequest) -> FloorResult:
    data = catalog()
    if request.operation_date < date.fromisoformat(data["effective_from"]):
        raise ValueError("Não há tabela versionada para a data informada.")
    coefficient = next(
        (
            r
            for r in data["tables"][request.table]
            if r["cargo_type"] == request.cargo_type
            and r["axle_count"] == request.axle_count
        ),
        None,
    )
    if coefficient is None:
        raise ValueError("Combinação de carga/eixos não prevista nesta tabela ANTT.")
    ccd, cc = Decimal(coefficient["CCD"]), Decimal(coefficient["CC"])
    displacement = request.distance_km * ccd
    return FloorResult(
        parameters=request,
        CCD=ccd,
        CC=cc,
        displacement_cost=displacement,
        floor_total=(displacement + cc).quantize(Decimal("0.01"), ROUND_HALF_UP),
        regulation=data["regulation"],
        effective_from=data["effective_from"],
        source=data["source"],
        diesel_reference_price=data["diesel_reference_price"],
        exclusions="Piso da operação informada; não é previsão de mercado. "
        "Pedágio e demais parcelas não incluídas devem ser tratados separadamente.",
    )
