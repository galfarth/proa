from decimal import Decimal

from sqlalchemy import func, select

from app.models.fleet import FleetVehicle
from app.models.quotation import Bid, Demand, Proposal
from app.repositories.quotation import (
    bid_status,
    demand_query,
    demand_status,
    proposal_query,
    proposal_status,
)


def operations(db, members, carrier, filters, start, end):
    def distribution(query, expression):
        sub = query.with_only_columns(expression.label("state")).subquery()
        return dict(
            db.execute(select(sub.c.state, func.count()).group_by(sub.c.state)).all()
        )

    if carrier:
        pq = proposal_query(members).where(
            Proposal.carrier_company_id == filters.company_id,
            Proposal.carrier_branch_id == filters.branch_id,
        )
        demand_counts = {}
        bid_counts = {}
    else:
        dq = demand_query(members).where(
            Demand.company_id == filters.company_id,
            Demand.branch_id == filters.branch_id,
        )
        ids = dq.with_only_columns(Demand.id)
        bq = select(Bid).where(Bid.demand_id.in_(ids))
        pq = select(Proposal).where(Proposal.bid_id.in_(bq.with_only_columns(Bid.id)))
        demand_counts = distribution(
            dq.where(Demand.created_at >= start, Demand.created_at < end),
            demand_status(),
        )
        bid_counts = distribution(
            bq.where(Bid.created_at >= start, Bid.created_at < end), bid_status()
        )
    pq = pq.where(Proposal.created_at >= start, Proposal.created_at < end)
    if filters.carrier_company_id:
        pq = pq.where(Proposal.carrier_company_id == filters.carrier_company_id)
    proposal_counts = distribution(pq, proposal_status())
    total = sum(proposal_counts.values())
    fleet = None
    if carrier:
        q = (
            select(func.count())
            .select_from(FleetVehicle)
            .where(
                FleetVehicle.company_id == filters.company_id,
                FleetVehicle.is_active.is_(True),
            )
        )
        fleet = {
            "registered": db.scalar(q),
            "available": db.scalar(q.where(FleetVehicle.is_available.is_(True))),
        }
    return {
        "demands": demand_counts,
        "bids": bid_counts,
        "proposals": proposal_counts,
        "proposal_success_percent": str(
            (Decimal(proposal_counts.get("SELECTED", 0)) * 100 / total).quantize(
                Decimal(".01")
            )
        )
        if total
        else None,
        "fleet": fleet,
        "scope_note": ("Demandas/Bids/Propostas por criação na empresa/filial; "
                       "não filtrados pela rota/base de preço contratual. "
                       "Frota é o total atual da empresa."),
    }
