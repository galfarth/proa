"""Database-only coefficients and tenant-scoped calculation snapshots."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, select

from app.domain.antt.calculator import calculate
from app.domain.antt.commercial import calculate_commercial
from app.domain.antt.schemas import FloorCategoryCurve, FloorDistanceCurve
from app.domain.antt.validity import CalculationPurpose, validity
from app.models.antt import AnttCalculation, AnttCoefficient, AnttVersion
from app.services.master_data import scoped_members
from app.services.quotation import commit


def catalog(
    db,
    operation_date: date | None = None,
    purpose: CalculationPurpose = "CONFIRMED_DATE",
):
    query = select(AnttVersion)
    if operation_date:
        query = query.where(
            AnttVersion.effective_from <= operation_date,
        )
    version = db.scalar(query.order_by(AnttVersion.effective_from.desc()).limit(1))
    if version is None:
        raise HTTPException(
            422,
            "Nenhuma tabela oficial validada para esta data. "
            "Atualização/revisão necessária.",
        )
    coverage = {}
    if operation_date:
        try:
            coverage = validity(
                operation_date,
                version.effective_from,
                version.effective_until,
                version.confirmed_through,
                purpose,
            )
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
    tables = {k: [] for k in "ABCD"}
    for row in db.scalars(
        select(AnttCoefficient)
        .where(AnttCoefficient.version_id == version.id)
        .order_by(
            AnttCoefficient.category,
            AnttCoefficient.cargo_type,
            AnttCoefficient.axle_count,
        )
    ):
        tables[row.category].append(
            dict(
                cargo_type=row.cargo_type,
                axle_count=row.axle_count,
                CCD=str(row.ccd),
                CC=str(row.cc),
            )
        )
    return dict(
        version_id=str(version.id),
        version=version.code,
        regulation=version.regulation,
        effective_from=version.effective_from.isoformat(),
        effective_until=version.effective_until.isoformat()
        if version.effective_until
        else None,
        confirmed_through=version.confirmed_through.isoformat(),
        source=version.source,
        publication_date=version.publication_date.isoformat(),
        currency=version.currency,
        update_status=version.evidence.get("update_check", {}).get(
            "status", "VERIFIED"
        ),
        source_sha256=version.source_sha256,
        coefficients_sha256=version.coefficients_sha256,
        diesel_reference_price=str(version.diesel_reference_price),
        tables=tables,
        **coverage,
    )


def version_history(db):
    """List only persisted, source-identified ANTT releases."""
    rows = db.execute(
        select(AnttVersion, func.count(AnttCoefficient.id))
        .outerjoin(AnttCoefficient, AnttCoefficient.version_id == AnttVersion.id)
        .group_by(AnttVersion.id)
        .order_by(AnttVersion.effective_from.desc())
    )
    return [
        {
            "id": str(version.id),
            "code": version.code,
            "regulation": version.regulation,
            "act_type": version.act_type,
            "act_number": version.act_number,
            "publication_date": version.publication_date.isoformat(),
            "effective_from": version.effective_from.isoformat(),
            "effective_until": version.effective_until.isoformat()
            if version.effective_until
            else None,
            "confirmed_through": version.confirmed_through.isoformat(),
            "source": version.source,
            "source_sha256": version.source_sha256,
            "coefficients_sha256": version.coefficients_sha256,
            "diesel_reference_price": str(version.diesel_reference_price),
            "coefficient_count": count,
        }
        for version, count in rows
    ]


def distance_curve(db, request: FloorDistanceCurve):
    """Return reproducible base-formula scenarios from the applicable release."""
    release = catalog(db, request.operation_date, request.purpose)
    coefficient = next(
        (
            item
            for item in release["tables"][request.table]
            if item["cargo_type"] == request.cargo_type
            and item["axle_count"] == request.axle_count
        ),
        None,
    )
    if coefficient is None:
        raise HTTPException(
            422,
            "A versão oficial não contém essa combinação de categoria, carga e eixos.",
        )
    ccd, cc = Decimal(coefficient["CCD"]), Decimal(coefficient["CC"])
    return {
        "status": "OFFICIAL_BASE_FORMULA_SCENARIO",
        **{
            key: release[key]
            for key in (
                "purpose",
                "reference_date",
                "requires_revalidation",
                "validity_note",
            )
        },
        "version": release["version"],
        "regulation": release["regulation"],
        "effective_from": release["effective_from"],
        "confirmed_through": release["confirmed_through"],
        "source": release["source"],
        "table": request.table,
        "cargo_type": request.cargo_type,
        "axle_count": request.axle_count,
        "CCD": str(ccd),
        "CC": str(cc),
        "formula": "distance_km × CCD + CC",
        "exclusions": (
            "Base da fórmula apenas; não inclui retorno vazio obrigatório, "
            "pedágio ou outras parcelas específicas da operação."
        ),
        "points": [
            {
                "distance_km": str(distance),
                "base_floor": str(
                    (distance * ccd + cc).quantize(
                        Decimal("0.01"), rounding=ROUND_HALF_UP
                    )
                ),
            }
            for distance in request.distances_km
        ],
    }


def category_curve(db, request: FloorCategoryCurve):
    """Compare only published category/axle combinations for the same release."""
    release = catalog(db, request.operation_date, request.purpose)
    series = {}
    excluded = []
    exclusion_reasons = {}
    for category in "ABCD":
        if category in {"C", "D"} and not request.high_performance_confirmed:
            excluded.append(category)
            exclusion_reasons[category] = (
                "exige confirmação de enquadramento de alto desempenho"
            )
            continue
        row = next(
            (
                item
                for item in release["tables"][category]
                if item["cargo_type"] == request.cargo_type
                and item["axle_count"] == request.axle_count
            ),
            None,
        )
        if row is None:
            excluded.append(category)
            exclusion_reasons[category] = (
                "a tabela oficial não contém esta combinação de carga e eixos"
            )
            continue
        ccd, cc = Decimal(row["CCD"]), Decimal(row["CC"])
        series[category] = [
            {
                "distance_km": str(distance),
                "base_floor": str(
                    (distance * ccd + cc).quantize(
                        Decimal("0.01"), rounding=ROUND_HALF_UP
                    )
                ),
            }
            for distance in request.distances_km
        ]
    return {
        "status": "OFFICIAL_CATEGORY_SCENARIO",
        **{
            key: release[key]
            for key in (
                "purpose",
                "reference_date",
                "requires_revalidation",
                "validity_note",
            )
        },
        "version": release["version"],
        "regulation": release["regulation"],
        "effective_from": release["effective_from"],
        "confirmed_through": release["confirmed_through"],
        "source": release["source"],
        "cargo_type": request.cargo_type,
        "axle_count": request.axle_count,
        "high_performance_confirmed": request.high_performance_confirmed,
        "excluded_categories": excluded,
        "exclusion_reasons": exclusion_reasons,
        "methodology_note": (
            "Categorias representam enquadramentos veiculares distintos; a curva "
            "compara valores da fórmula-base e não declara equivalência operacional."
        ),
        "series": series,
    }


def calculate_stored(db, profile, request, company_id, branch_id, route_id=None):
    scoped_members(db, profile, company_id, branch_id)
    if request.distance_source == "CONFIRMED_ROUTE":
        from app.models.master_data import Location, Route

        route = db.get(Route, route_id) if route_id else None
        if route is None or route.company_id != company_id:
            raise HTTPException(422, "Rota não pertence ao contexto autorizado.")
        if route.distance_km != request.distance_km:
            raise HTTPException(422, "Distância divergente da rota cadastrada.")
        origin, destination = (
            db.get(Location, route.origin_location_id),
            db.get(Location, route.destination_location_id),
        )

        def matches_location(value, location):
            return value in {
                location.name,
                f"{location.city}/{location.state}".strip("/"),
            }

        if not matches_location(request.origin, origin) or not matches_location(
            request.destination, destination
        ):
            raise HTTPException(422, "Origem/destino divergentes da rota.")
    data = catalog(db, request.operation_date, request.purpose)
    result = calculate(request, data)
    result.calculation_id = uuid4()
    row = AnttCalculation(
        id=result.calculation_id,
        version_id=UUID(data["version_id"]),
        company_id=company_id,
        branch_id=branch_id,
        created_by=profile.id,
        snapshot=result.model_dump(mode="json"),
    )
    db.add(row)
    commit(db)
    return result


def history(db, profile, company_id, branch_id):
    scoped_members(db, profile, company_id, branch_id)
    return [
        r.snapshot
        for r in db.scalars(
            select(AnttCalculation)
            .where(
                AnttCalculation.company_id == company_id,
                AnttCalculation.branch_id == branch_id,
            )
            .order_by(AnttCalculation.created_at.desc())
            .limit(50)
        )
    ]


def commercial(db, profile, request):
    scoped_members(db, profile, request.company_id, request.branch_id)
    row = db.scalar(
        select(AnttCalculation).where(
            AnttCalculation.id == request.calculation_id,
            AnttCalculation.company_id == request.company_id,
            AnttCalculation.branch_id == request.branch_id,
        )
    )
    if row is None:
        raise HTTPException(404, "Cálculo não encontrado nesta filial.")
    floor = row.snapshot
    params = floor["parameters"]
    if params["empty_return_required"]:
        raise HTTPException(
            422, "A fórmula comercial não contempla retorno vazio obrigatório."
        )
    result = calculate_commercial(
        distance=Decimal(params["distance_km"]),
        radius=request.radius_km,
        ccd=Decimal(floor["CCD"]),
        cc=Decimal(floor["CC"]),
        weight=request.weight_t,
        divisor=(Decimal("100") - request.icms_percent - request.margin_percent)
        / Decimal("100"),
        toll=Decimal(params["toll_value"]),
    )
    return {
        **result,
        "requires_revalidation": floor.get("requires_revalidation", False),
        "validity_note": floor.get("validity_note", ""),
        "reference_date": floor.get("reference_date"),
        "operation_date": params["operation_date"],
        "version": floor["version"],
    }
