"""Explainable prospecting from the requesting shipper's own history only."""

from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import func, select

from app.models.company import Company
from app.models.contract import Contract
from app.models.quotation import Bid, BidCarrier, Demand, Proposal
from app.models.user_profile import ProfileType
from app.repositories.quotation import demand_query
from app.services.master_data import scoped_members
from app.services.quotation import commit, owned_bid


def prospect(db, profile, filters):
    if profile.profile_type != ProfileType.SHIPPER:
        raise HTTPException(403, "Prospecção disponível ao Embarcador.")
    members = scoped_members(db, profile, filters.company_id, filters.branch_id)
    visible = (
        demand_query(members)
        .where(
            Demand.company_id == filters.company_id,
            Demand.branch_id == filters.branch_id,
        )
        .with_only_columns(Demand.id)
    )
    query = (
        select(Proposal, Demand)
        .join(Bid, Proposal.bid_id == Bid.id)
        .join(Demand, Demand.id == Bid.demand_id)
        .where(Demand.id.in_(visible))
    )
    for key in ["origin", "destination"]:
        if value := getattr(filters, key):
            query = query.where(getattr(Demand, key).icontains(value, autoescape=True))
    if filters.product_id:
        query = query.where(Demand.product_id == filters.product_id)
    if filters.vehicle_type_id:
        query = query.where(Proposal.vehicle_type_id == filters.vehicle_type_id)
    if filters.capacity_min:
        query = query.where(Proposal.available_capacity >= filters.capacity_min)
    if filters.available_on:
        query = query.where(
            Proposal.loading_availability <= filters.available_on,
            Proposal.validity_date >= filters.available_on,
        )
    if filters.state:
        # Historical route text, not an assertion of registered coverage.
        query = query.where(
            Demand.origin.icontains("/" + filters.state, autoescape=True)
            | Demand.destination.icontains("/" + filters.state, autoescape=True)
        )
    grouped = {}
    for proposal, demand in db.execute(query):
        row = grouped.setdefault(
            proposal.carrier_company_id,
            {"proposals": [], "routes": set(), "capacity": proposal.available_capacity},
        )
        row["proposals"].append(proposal.id)
        row["routes"].add(f"{demand.origin} → {demand.destination}")
        row["capacity"] = max(row["capacity"], proposal.available_capacity)
    results = []
    for carrier_id, row in grouped.items():
        company = db.get(Company, carrier_id)
        if not company or not company.is_active:
            continue
        count = db.scalar(
            select(func.count())
            .select_from(Contract)
            .where(
                Contract.company_id == filters.company_id,
                Contract.branch_id == filters.branch_id,
                Contract.carrier_company_id == carrier_id,
                Contract.proposal_id.in_(row["proposals"]),
            )
        )
        results.append(
            {
                "carrier_company_id": str(carrier_id),
                "carrier_name": company.trade_name,
                "proposal_count": len(row["proposals"]),
                "contract_count": count,
                "historical_capacity": str(row["capacity"]),
                "routes": sorted(row["routes"]),
                "explanation": f"{count} contrato(s) no histórico da filial.",
                "availability_note": "Capacidade histórica; confirmar na cotação.",
            }
        )
    results.sort(
        key=lambda r: (-r["contract_count"], -r["proposal_count"], r["carrier_name"])
    )
    start = (filters.page - 1) * filters.page_size
    return {
        "items": results[start : start + filters.page_size],
        "total": len(results),
        "page": filters.page,
        "page_size": filters.page_size,
    }


def invite(db, profile, bid_id, carrier_id):
    if profile.profile_type != ProfileType.SHIPPER:
        raise HTTPException(403, "Somente o Embarcador convida transportadoras.")
    bid = owned_bid(db, profile, bid_id, lock=True)
    if bid.status not in {"DRAFT", "OPEN"} or (
        bid.status == "OPEN" and bid.deadline.replace(tzinfo=UTC) <= datetime.now(UTC)
    ):
        raise HTTPException(409, "Bid não recebe novos convites.")
    company = db.get(Company, carrier_id)
    if not company or not company.is_active or company.company_type != "CARRIER":
        raise HTTPException(422, "Transportadora indisponível.")
    existing = db.scalar(
        select(BidCarrier).where(
            BidCarrier.bid_id == bid_id, BidCarrier.carrier_company_id == carrier_id
        )
    )
    if existing is None:
        db.add(BidCarrier(bid_id=bid_id, carrier_company_id=carrier_id))
        commit(db)
    return {"bid_id": bid_id, "carrier_company_id": carrier_id, "invited": True}
