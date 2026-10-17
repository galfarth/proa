"""Database-only coefficients and tenant-scoped calculation snapshots."""

from datetime import date
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import or_, select

from app.domain.antt.calculator import calculate
from app.models.antt import AnttCalculation, AnttCoefficient, AnttVersion
from app.services.master_data import scoped_members
from app.services.quotation import commit


def catalog(db, operation_date: date | None = None):
    query = select(AnttVersion)
    if operation_date:
        query = query.where(
            AnttVersion.effective_from <= operation_date,
            AnttVersion.confirmed_through >= operation_date,
            or_(
                AnttVersion.effective_until.is_(None),
                AnttVersion.effective_until >= operation_date,
            ),
        )
    version = db.scalar(query.order_by(AnttVersion.effective_from.desc()).limit(1))
    if version is None:
        raise HTTPException(
            422,
            "Nenhuma tabela oficial validada para esta data. "
            "Atualização/revisão necessária.",
        )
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
    )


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
        if request.origin != origin.name or request.destination != destination.name:
            raise HTTPException(422, "Origem/destino divergentes da rota.")
    data = catalog(db, request.operation_date)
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
