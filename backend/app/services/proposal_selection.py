"""Company-scoped, serialized decisions. Monetary calculations use Decimal."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import MetaData, Table, inspect, select
from sqlalchemy.orm import Session

from app.models.bid_selection import BidSelection
from app.models.company import Company
from app.models.quotation import Demand, Proposal
from app.services.quotation import commit, owned_bid
from app.services.quotation_views import (
    bid_view,
    effective_proposal_status,
    proposal_view,
)


def active_selection(db, bid_id):
    return db.scalar(
        select(BidSelection).where(
            BidSelection.bid_id == bid_id, BidSelection.reversed_at.is_(None)
        )
    )


def contract_exists(db, selection):
    # Contracts are not implemented. Fail closed if a future table exists without
    # the agreed link; future contract creation must lock this same Bid first.
    connection = db.connection()
    if not inspect(connection).has_table("contracts"):
        return False
    table = Table("contracts", MetaData(), autoload_with=connection)
    if "bid_selection_id" not in table.c:
        return True
    return (
        db.scalar(
            select(table.c.id).where(table.c.bid_selection_id == selection.id).limit(1)
        )
        is not None
    )


def selection_history(db, profile, bid_id):
    owned_bid(db, profile, bid_id)
    rows = db.scalars(
        select(BidSelection)
        .where(BidSelection.bid_id == bid_id)
        .order_by(BidSelection.selected_at.desc(), BidSelection.id)
    ).all()
    active = next((row for row in rows if row.reversed_at is None), None)
    return {
        "active": active,
        "history": rows,
        "can_reverse": active is not None and not contract_exists(db, active),
    }


def comparison(db, profile, bid_id):
    bid = owned_bid(db, profile, bid_id)
    rows = db.scalars(
        select(Proposal)
        .where(Proposal.bid_id == bid_id)
        .order_by(Proposal.freight_value, Proposal.created_at, Proposal.id)
    ).all()
    today = datetime.now(UTC).date()
    eligible = [
        p
        for p in rows
        if effective_proposal_status(p, today)
        in {"SUBMITTED", "SELECTED", "NOT_SELECTED"}
        and p.validity_date >= today
    ]
    lowest = min((p.freight_value for p in eligible), default=None)
    largest = max((p.available_capacity for p in eligible), default=None)
    first = min((p.validity_date for p in eligible), default=None)
    prices = [p.freight_value for p in eligible]
    selectable = (
        bid.status in {"OPEN", "UNDER_REVIEW"} and active_selection(db, bid.id) is None
    )
    result = []
    for p in rows:
        valid = p in eligible
        result.append(
            proposal_view(db, p)
            | {
                "difference_from_lowest": str(p.freight_value - lowest)
                if lowest is not None
                else None,
                "is_lowest_price": valid and p.freight_value == lowest,
                "is_price_tied": valid and prices.count(p.freight_value) > 1,
                "is_highest_capacity": valid and p.available_capacity == largest,
                "expires_first": valid and p.validity_date == first,
                "is_expired": effective_proposal_status(p, today) == "EXPIRED",
                "can_select": selectable
                and effective_proposal_status(p, today) == "SUBMITTED",
            }
        )
    return {
        "bid": bid_view(bid),
        "lowest_price": str(lowest) if lowest is not None else None,
        "proposals": result,
    }


def select_proposal(db: Session, profile, proposal_id: UUID, payload):
    bid = owned_bid(db, profile, payload.bid_id, lock=True)
    proposal = db.scalar(
        select(Proposal)
        .where(Proposal.id == proposal_id, Proposal.bid_id == bid.id)
        .with_for_update()
    )
    if proposal is None:
        raise HTTPException(404, "Proposta não encontrada neste Bid.")
    if active_selection(db, bid.id) is not None:
        raise HTTPException(409, "Este Bid já possui uma seleção ativa.")
    if bid.status not in {"OPEN", "UNDER_REVIEW"}:
        raise HTTPException(409, "Este Bid não permite seleção.")
    now = datetime.now(UTC)
    if effective_proposal_status(proposal, now.date()) != "SUBMITTED":
        raise HTTPException(409, "A proposta não está disponível para seleção.")
    snapshot = {
        key: (str(value) if value is not None else None)
        for key in [
            "carrier_company_id",
            "freight_value",
            "price_per_ton",
            "available_capacity",
            "vehicle_type_id",
            "validity_date",
            "loading_availability",
            "notes",
        ]
        for value in [getattr(proposal, key)]
    }
    demand = db.get(Demand, bid.demand_id)
    snapshot.update(
        proposal_id=str(proposal.id),
        carrier_name=db.get(Company, proposal.carrier_company_id).trade_name,
        vehicle_type=proposal.vehicle_type,
        unit=demand.unit,
        pricing_basis=bid.pricing_basis,
        quotation_mode=bid.quotation_mode,
        procurement_type=bid.procurement_type,
        volume=str(demand.volume),
        company_id=str(demand.company_id),
    )
    decision = BidSelection(
        bid_id=bid.id,
        proposal_id=proposal.id,
        selected_by=profile.id,
        selected_at=now,
        justification=payload.justification,
        decision_snapshot=snapshot,
    )
    db.add(decision)
    for row in db.scalars(
        select(Proposal).where(Proposal.bid_id == bid.id).with_for_update()
    ):
        state = effective_proposal_status(row, now.date())
        row.status = (
            "SELECTED"
            if row.id == proposal.id
            else ("NOT_SELECTED" if state == "SUBMITTED" else state)
        )
    bid.status = "AWARDED"
    commit(db)
    db.refresh(decision)
    return decision


def reverse_selection(db, profile, bid_id, payload):
    bid = owned_bid(db, profile, bid_id, lock=True)
    decision = active_selection(db, bid.id)
    if decision is None:
        raise HTTPException(409, "Não existe seleção ativa para reverter.")
    if contract_exists(db, decision):
        raise HTTPException(409, "Seleção vinculada a contrato; reversão bloqueada.")
    now = datetime.now(UTC)
    decision.reversed_at, decision.reversed_by, decision.reversal_reason = (
        now,
        profile.id,
        payload.reason,
    )
    for row in db.scalars(
        select(Proposal).where(Proposal.bid_id == bid.id).with_for_update()
    ):
        if row.status not in {"EXPIRED", "WITHDRAWN"}:
            row.status = "EXPIRED" if row.validity_date < now.date() else "SUBMITTED"
    bid.status = "UNDER_REVIEW"
    commit(db)
    return decision
