from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select

from app.api.routes.quotation import DB, Shipper, no_cache
from app.models.administration import CompanyDetails
from app.models.company import Company
from app.schemas.prospecting import InviteCarrier, ProspectFilters, ProspectPage
from app.services import carrier_relationship, prospecting
from app.services.master_data import scoped_members
from app.services.sorting import ordering, sorted_rows

router = APIRouter(tags=["prospecting"], dependencies=[Depends(no_cache)])


def carrier_public_view(db, company):
    details = db.get(CompanyDetails, company.id)
    return {
        "id": str(company.id),
        "name": company.trade_name,
        "legal_name": company.legal_name,
        "tax_id": company.tax_id,
        "code": company.code,
        "city": details.city if details else "",
        "state": details.state if details else "",
        "coverage_states": details.coverage_states if details else [],
        "coverage_is_test": False,
        "rntrc": company.code.removeprefix("ANTT-")
        if company.code.startswith("ANTT-")
        else None,
        "source_note": "ANTT, setembro de 2026; confirme a situação atual."
        if company.code.startswith("ANTT-")
        else "Cadastro informado na plataforma.",
    }


@router.get("/carriers")
def carriers(
    db: DB,
    profile: Shipper,
    company_id: UUID,
    branch_id: UUID,
    q: str = "",
    history_only: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort: str = Query("", max_length=40),
):
    members = scoped_members(db, profile, company_id, branch_id)
    query = select(Company).where(
        Company.company_type == "CARRIER", Company.is_active.is_(True)
    )
    if history_only:
        known = carrier_relationship.with_history(
            db, profile, members, company_id, branch_id
        ).subquery()
        query = query.where(Company.id.in_(select(known.c[0])))
    if q.strip():
        query = query.where(
            or_(
                Company.trade_name.icontains(q.strip(), autoescape=True),
                Company.tax_id.icontains(q.strip(), autoescape=True),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    start = (page - 1) * page_size
    default = (Company.trade_name, Company.id)
    if sort.removeprefix("-") == "relationship":
        every = db.scalars(query.order_by(*default)).all()
        known = carrier_relationship.relationships(
            db, profile, members, company_id, branch_id, [row.id for row in every]
        )
        counts = ("active_contracts", "contracts", "proposals")
        rank = {row.id: tuple(known[row.id][key] for key in counts) for row in every}
        rows = sorted_rows(every, sort, {"relationship": lambda row: rank[row.id]})
        rows = rows[start : start + page_size]
    else:
        columns = {
            "name": Company.trade_name,
            "location": (CompanyDetails.state, CompanyDetails.city),
            "coverage": func.json_array_length(CompanyDetails.coverage_states),
        }
        rows = db.scalars(
            query.outerjoin(CompanyDetails, CompanyDetails.company_id == Company.id)
            .order_by(*ordering(sort, columns, *default))
            .offset(start)
            .limit(page_size)
        ).all()
    details = (
        list(
            db.scalars(
                select(CompanyDetails).where(
                    CompanyDetails.company_id.in_({row.id for row in rows})
                )
            )
        )
        if rows
        else []
    )
    items = [carrier_public_view(db, row) for row in rows]
    details.clear()
    history = carrier_relationship.relationships(
        db, profile, members, company_id, branch_id, [row.id for row in rows]
    )
    for item, row in zip(items, rows, strict=True):
        item["relationship"] = history[row.id]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/carriers/{carrier_id}")
def carrier_detail(
    carrier_id: UUID, db: DB, profile: Shipper, company_id: UUID, branch_id: UUID
):
    members = scoped_members(db, profile, company_id, branch_id)
    company = db.get(Company, carrier_id)
    if not company or company.company_type != "CARRIER" or not company.is_active:
        raise HTTPException(404, "Transportadora não encontrada.")
    history = carrier_relationship.relationships(
        db, profile, members, company_id, branch_id, [company.id]
    )
    return carrier_public_view(db, company) | {"relationship": history[company.id]}


@router.get("/prospecting", response_model=ProspectPage)
def search(db: DB, profile: Shipper, filters: Annotated[ProspectFilters, Query()]):
    return prospecting.prospect(db, profile, filters)


@router.post("/bids/{bid_id}/invitations")
def invite(bid_id: UUID, body: InviteCarrier, db: DB, profile: Shipper):
    return prospecting.invite(db, profile, bid_id, body.carrier_company_id)
