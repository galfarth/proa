from datetime import UTC, datetime, time, timedelta

from sqlalchemy import String, cast, func, or_, select

from app.models.quotation import Bid, Demand, Proposal
from app.repositories.quotation import (
    bid_status,
    demand_query,
    demand_status,
    opportunity_query,
    proposal_query,
    proposal_status,
)
from app.services.quotation_views import demand_view, opportunity_view, proposal_view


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
        prefix = {"demands": "DEM", "opportunities": "BID", "proposals": "PROP"}[kind]
        display_code = (
            prefix
            + "-"
            + cast(func.extract("year", model.created_at), String)
            + "-"
            + func.upper(func.substr(cast(model.id, String), 1, 6))
        )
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
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(
        query.order_by(model.created_at.desc(), model.id)
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()

    def present(row):
        if kind == "demands":
            return demand_view(db, row)
        if kind == "opportunities":
            return opportunity_view(db, row, members)
        return proposal_view(db, row)

    return {
        "items": [present(row) for row in rows],
        "total": total,
        "counts": counts,
        "page": filters.page,
        "page_size": filters.page_size,
    }
