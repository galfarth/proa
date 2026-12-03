from datetime import UTC, datetime, time, timedelta

from sqlalchemy import func, or_, select

from app.models.quotation import Bid, Demand, Proposal
from app.repositories.quotation import (
    bid_status,
    demand_query,
    demand_status,
    opportunity_query,
    proposal_query,
    proposal_status,
)
from app.services.quotation_pages import (
    demand_page_views,
    opportunity_page_views,
    proposal_page_views,
)
from app.services.sorting import company_name, ordering, rank

STATUS_ORDER = {
    "demands": ["DRAFT", "QUOTATION", "DECISION"],
    "opportunities": ["OPEN", "UNDER_REVIEW", "AWARDED", "CLOSED", "CANCELLED"],
    "proposals": ["SUBMITTED", "SELECTED", "NOT_SELECTED", "EXPIRED", "WITHDRAWN"],
}


def sort_columns(kind, model, status):
    columns = {
        "code": model.code,
        "route": (Demand.origin, Demand.destination),
        "volume": Demand.volume,
        "status": rank(status, STATUS_ORDER[kind]),
        "created": model.created_at,
    }
    if kind == "demands":
        columns["proposals"] = (
            select(func.count(Proposal.id))
            .join(Bid, Bid.id == Proposal.bid_id)
            .where(Bid.demand_id == Demand.id)
            .correlate(Demand)
            .scalar_subquery()
        )
    elif kind == "opportunities":
        columns["deadline"] = Bid.deadline
        columns["loading"] = Demand.loading_date
        columns["company"] = company_name(Demand.company_id)
    else:
        columns["value"] = Proposal.freight_value
    return columns


def filtered(query, filters, kind):
    for field in [
        "origin_location_id",
        "destination_location_id",
        "product_id",
        "packaging_id",
        "unit_id",
        "vehicle_type_id",
        "route_id",
    ]:
        if getattr(filters, field) is not None:
            query = query.where(getattr(Demand, field) == getattr(filters, field))
    for field in ["origin", "destination", "product"]:
        value = getattr(filters, field)
        if value:
            query = query.where(
                getattr(Demand, field).icontains(value, autoescape=True)
            )
    if filters.q:
        model = {"demands": Demand, "opportunities": Bid, "proposals": Proposal}[kind]
        display_code = model.code
        query = query.where(
            or_(
                display_code.icontains(filters.q, autoescape=True),
                Demand.origin.icontains(filters.q, autoescape=True),
                Demand.destination.icontains(filters.q, autoescape=True),
                Demand.product.icontains(filters.q, autoescape=True),
            )
        )
    for column, value in [
        (Demand.company_id, filters.company_id if kind == "demands" else None),
        (Demand.branch_id, filters.branch_id if kind == "demands" else None),
        (Demand.company_id, filters.shipper_company_id),
        (Demand.created_by, filters.created_by),
    ]:
        if value is not None:
            query = query.where(column == value)
    for column, lower, upper in [
        (Demand.loading_date, filters.loading_from, filters.loading_to),
        (Demand.volume, filters.volume_min, filters.volume_max),
    ]:
        if lower is not None:
            query = query.where(column >= lower)
        if upper is not None:
            query = query.where(column <= upper)
    created = (
        Proposal.created_at
        if kind == "proposals"
        else (Bid.publication_date if kind == "opportunities" else Demand.created_at)
    )
    if filters.date_from:
        query = query.where(
            created >= datetime.combine(filters.date_from, time.min, tzinfo=UTC)
        )
    if filters.date_to:
        query = query.where(
            created
            < datetime.combine(
                filters.date_to + timedelta(days=1), time.min, tzinfo=UTC
            )
        )
    if kind == "proposals":
        if filters.value_min is not None:
            query = query.where(Proposal.freight_value >= filters.value_min)
        if filters.value_max is not None:
            query = query.where(Proposal.freight_value <= filters.value_max)
    return query


def listing(db, members, filters, kind):
    model, query, status = {
        "demands": (Demand, demand_query(members), demand_status()),
        "opportunities": (Bid, opportunity_query(members), bid_status()),
        "proposals": (Proposal, proposal_query(members), proposal_status()),
    }[kind]
    if kind == "proposals":
        if filters.company_id:
            query = query.where(Proposal.carrier_company_id == filters.company_id)
        if filters.branch_id:
            query = query.where(Proposal.carrier_branch_id == filters.branch_id)
    query = filtered(query, filters, kind)
    counts = dict(
        db.execute(query.with_only_columns(status, func.count()).group_by(status)).all()
    )
    if filters.status:
        query = query.where(status == filters.status)
    total = counts.get(filters.status, 0) if filters.status else sum(counts.values())
    rows = db.scalars(
        query.order_by(
            *ordering(
                filters.sort,
                sort_columns(kind, model, status),
                model.created_at.desc(),
                model.id,
            )
        )
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()

    if kind == "opportunities":
        items = opportunity_page_views(db, rows, members)
    elif kind == "proposals":
        items = proposal_page_views(db, rows)
    else:
        items = demand_page_views(db, rows)

    return {
        "items": items,
        "total": total,
        "counts": counts,
        "page": filters.page,
        "page_size": filters.page_size,
    }
