"""Database-only coefficients and tenant-scoped calculation snapshots."""

from datetime import date
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, select

from app.domain.antt.calculator import calculate
from app.domain.antt.commercial import calculate_commercial
from app.domain.antt.schemas import (
    DemandFloorReference,
    FloorCategoryCurve,
    FloorDistanceCurve,
)
from app.domain.antt.validity import CalculationPurpose, validity
from app.domain.vehicle_payload import (
    MAX_VEHICLES,
    is_plausible_payload,
    typical_payload,
)
from app.models.antt import AnttCalculation, AnttCoefficient, AnttVersion
from app.models.master_data import Packaging, Route, VehicleType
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


def demand_reference(db, request):
    """ANTT floor of a planned demand, as a reference only (nothing is stored).

    Table A (composition, conventional operation), base formula
    ``distance × CCD + CC`` per vehicle, without toll or empty return. The
    number of vehicles uses the demand's minimum capacity per vehicle or the
    typical payload of the vehicle type. It is a regulatory reference, not a
    market price estimate.
    """
    vehicle = db.get(VehicleType, request.vehicle_type_id)
    if vehicle is None or not vehicle.is_active:
        raise HTTPException(422, "Tipo de veículo inválido.")
    if not vehicle.axle_count:
        raise HTTPException(422, "O tipo de veículo não tem número de eixos.")
    if vehicle.category == "TRACTOR":
        # Its axles are not the whole combination's, so the floor would be too low.
        raise HTTPException(
            422,
            "O cavalo mecânico sozinho não tem piso: selecione o conjunto com a "
            "carreta.",
        )
    release = catalog(db, request.operation_date, "QUOTE_SIMULATION")
    coefficient = next(
        (
            item
            for item in release["tables"]["A"]
            if item["cargo_type"] == request.cargo_type
            and item["axle_count"] == vehicle.axle_count
        ),
        None,
    )
    if coefficient is None:
        raise HTTPException(
            422,
            "A tabela ANTT não tem essa combinação de tipo de carga e eixos.",
        )
    ccd, cc = Decimal(coefficient["CCD"]), Decimal(coefficient["CC"])
    per_vehicle = (request.distance_km * ccd + cc).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    stated = request.minimum_capacity_t
    if stated and is_plausible_payload(vehicle, stated):
        payload, payload_source = stated, "DEMAND_MINIMUM"
    else:
        # A stated capacity outside the plausible range (legacy data) is ignored.
        payload = typical_payload(vehicle)
        payload_source = "TYPICAL_FALLBACK" if stated else "TYPICAL"
    vehicles = total = per_ton = None
    warning = ""
    if payload and request.volume_t:
        vehicles = int(
            (request.volume_t / payload).to_integral_value(rounding=ROUND_CEILING)
        )
        if vehicles > MAX_VEHICLES:
            warning = (
                f"A operação exigiria mais de {MAX_VEHICLES} veículos; o piso total "
                "e o valor por tonelada não são exibidos. Confira o volume e a "
                "capacidade por veículo."
            )
        else:
            total = per_vehicle * vehicles
            per_ton = (total / request.volume_t).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
    return {
        "table": "A",
        "cargo_type": request.cargo_type,
        "vehicle_type": vehicle.name,
        "axle_count": vehicle.axle_count,
        "distance_km": str(request.distance_km),
        "CCD": str(ccd),
        "CC": str(cc),
        "per_vehicle": str(per_vehicle),
        "payload_t": str(payload) if payload else None,
        "payload_source": payload_source if payload else None,
        "vehicles": vehicles,
        "total": str(total) if total is not None else None,
        "per_ton": str(per_ton) if per_ton is not None else None,
        "warning": warning,
        "version": release["version"],
        "regulation": release["regulation"],
        "requires_revalidation": release.get("requires_revalidation", False),
        "validity_note": release.get("validity_note", ""),
        "exclusions": (
            "Não inclui pedágio, retorno vazio nem outras parcelas da operação."
        ),
    }


def suggested_cargo(packaging):
    """ANTT cargo type implied by how the packaging carries the load, or ""."""
    if packaging is None:
        return ""
    if packaging.packaging_kind == "BULK":
        liquid = packaging.measurement_dimension == "VOLUME"
        return "Granel líquido" if liquid else "Granel sólido"
    return "Carga Geral" if packaging.packaging_kind == "UNITIZED" else ""


def opportunity_reference(
    db, demand, vehicle_type_id, capacity_t, cargo_type, carrier_distance_km=None
):
    """ANTT floor of an opportunity, so the carrier can weigh its own price.

    Uses what the shipper stated in the demand (distance, packaging, volume and
    date) and the carrier's vehicle. Without a vehicle, a 5-axle combination is
    the reference. ``reference`` is null while something is missing.

    ``distance_km`` in the answer is only what the shipper stated. The carrier's
    distance is a simulation, used when the shipper stated none, and is not saved.
    """
    route = db.get(Route, demand.route_id) if demand.route_id else None
    packaging = db.get(Packaging, demand.packaging_id) if demand.packaging_id else None
    distance_km = demand.distance_km or (route.distance_km if route else None)
    cargo_type = cargo_type or suggested_cargo(packaging)
    chosen = vehicle_type_id is not None
    vehicle_type_id = vehicle_type_id or demand.vehicle_type_id
    if vehicle_type_id is None:
        vehicle_type_id = db.scalar(
            select(VehicleType.id)
            .where(
                VehicleType.category == "COMBINATION",
                VehicleType.axle_count == 5,
                VehicleType.is_active.is_(True),
            )
            .order_by(VehicleType.name)
            .limit(1)
        )
    release = catalog(db, demand.loading_date, "QUOTE_SIMULATION")
    result = {
        "distance_km": str(distance_km) if distance_km else None,
        "cargo_type": cargo_type,
        "cargo_types": sorted({row["cargo_type"] for row in release["tables"]["A"]}),
        "reference": None,
    }
    distance_km = distance_km or carrier_distance_km
    if not (distance_km and cargo_type and vehicle_type_id):
        return result
    try:
        result["reference"] = demand_reference(
            db,
            DemandFloorReference(
                operation_date=demand.loading_date,
                cargo_type=cargo_type,
                vehicle_type_id=vehicle_type_id,
                distance_km=distance_km,
                volume_t=demand.volume if demand.unit == "t" else None,
                minimum_capacity_t=capacity_t or demand.minimum_vehicle_capacity_t,
            ),
        )
    except HTTPException:
        if chosen:
            raise
        # Nothing chosen yet: the carrier still needs the distance and cargo types.
        return result
    if capacity_t and result["reference"]["payload_source"] == "DEMAND_MINIMUM":
        result["reference"]["payload_source"] = "FLEET"
    return result
