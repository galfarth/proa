"""Pure Decimal calculation over an explicitly supplied validated release."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from .schemas import FloorRequest, FloorResult


def calculate(request: FloorRequest, data: dict) -> FloorResult:
    start = date.fromisoformat(str(data["effective_from"]))
    until = (
        date.fromisoformat(str(data["effective_until"]))
        if data.get("effective_until")
        else None
    )
    confirmed = date.fromisoformat(str(data["confirmed_through"]))
    if (
        request.operation_date < start
        or (until and request.operation_date > until)
        or request.operation_date > confirmed
    ):
        raise ValueError("Não há tabela validada e confirmada para a data informada.")
    rows = data["tables"][request.table]
    # Art. 5 §5: unlisted axle configuration uses nearest lower listed count.
    # Blank cargo cells are NOT interpolated or replaced by another cargo.
    axes = sorted({r["axle_count"] for group in data["tables"].values() for r in group})
    if not axes:
        raise ValueError("Tabela oficial sem coeficientes validados.")
    effective_axles = request.axle_count
    if effective_axles not in axes:
        effective_axles = max(
            (a for a in axes if a < effective_axles), default=min(axes)
        )
    row = next(
        (
            r
            for r in rows
            if r["cargo_type"] == request.cargo_type
            and r["axle_count"] == effective_axles
        ),
        None,
    )
    if row is None:
        raise ValueError("Combinação de carga/eixos sem coeficientes publicados.")
    ccd, cc = Decimal(row["CCD"]), Decimal(row["CC"])
    displacement = request.distance_km * ccd
    # Art. 5 §6; selected-operation CCD, using the composition axle count.
    # Independently checked against calculadorafrete.antt.gov.br, including B.
    return_cost = Decimal("0")
    return_ccd = None
    if request.empty_return_required:
        assert request.return_distance_km is not None
        return_ccd = ccd
        return_cost = Decimal("0.92") * return_ccd * request.return_distance_km
    base = (displacement + cc).quantize(Decimal("0.01"), ROUND_HALF_UP)
    returning = return_cost.quantize(Decimal("0.01"), ROUND_HALF_UP)
    minimum_freight = base + returning
    return FloorResult(
        parameters=request,
        CCD=ccd,
        CC=cc,
        displacement_cost=displacement,
        floor_total=base,
        minimum_freight=minimum_freight,
        empty_return_cost=returning,
        return_CCD=return_ccd,
        total_with_additions=minimum_freight + request.toll_value,
        effective_axle_count=effective_axles,
        version=data["version"],
        coefficients_sha256=data["coefficients_sha256"],
        regulation=data["regulation"],
        effective_from=start,
        effective_until=until,
        confirmed_through=confirmed,
        source=data["source"],
        diesel_reference_price=data["diesel_reference_price"],
        exclusions="Piso regulatório, não previsão de mercado nem orçamento completo. "
        "Pedágio informado e retorno obrigatório estão discriminados; lucro, tributos "
        "e parcelas negociadas não são estimados. Não é homologação pela ANTT.",
    )
