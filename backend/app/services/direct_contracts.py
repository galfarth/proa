"""Shipper-recorded commercial terms; never impersonates a carrier proposal."""

from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select

from app.models.bid_selection import BidSelection
from app.models.commercial_code import allocate
from app.models.company import Branch, Company
from app.models.contract import Contract
from app.models.master_data import Location, VehicleType
from app.models.quotation import BidCarrier, Demand, Proposal
from app.services.quotation import commit, owned_bid, validate_pricing_unit


def options(db, profile, bid_id):
    owned_bid(db, profile, bid_id)
    rows = db.execute(
        select(Company, Branch)
        .join(BidCarrier, BidCarrier.carrier_company_id == Company.id)
        .join(Branch, Branch.company_id == Company.id)
        .where(
            BidCarrier.bid_id == bid_id,
            Company.company_type == "CARRIER",
            Company.is_active.is_(True),
            Branch.is_active.is_(True),
        )
        .order_by(Company.trade_name, Branch.name, Branch.id)
    ).all()
    return [
        dict(
            company_id=c.id,
            company_name=c.trade_name,
            branch_id=b.id,
            branch_name=b.name,
            city=b.city,
            state=b.state,
        )
        for c, b in rows
    ]


def create(db, profile, bid_id, payload):
    # Shared bid lock serializes direct hiring and proposal selection.
    bid = owned_bid(db, profile, bid_id, lock=True)
    existing = db.scalar(select(Contract).where(Contract.bid_id == bid.id))
    if existing:
        if existing.contracting_method == "DIRECT" and existing.commercial_snapshot.get(
            "request_id"
        ) == str(payload.request_id):
            return existing
        raise HTTPException(
            409, "Este Bid já possui contrato. Consulte a contratação existente."
        )
    if bid.status not in {"OPEN", "UNDER_REVIEW"}:
        raise HTTPException(
            409, "A contratação direta exige um Bid publicado e sem decisão."
        )
    selection = db.scalar(
        select(BidSelection.id).where(
            BidSelection.bid_id == bid.id, BidSelection.reversed_at.is_(None)
        )
    )
    if selection:
        raise HTTPException(409, "Este Bid já possui uma seleção ativa.")
    eligible = options(db, profile, bid.id)
    if not any(
        o["company_id"] == payload.carrier_company_id
        and o["branch_id"] == payload.carrier_branch_id
        for o in eligible
    ):
        raise HTTPException(
            422, "Escolha uma filial ativa de transportadora convidada neste Bid."
        )
    now = datetime.now(UTC)
    if payload.valid_until < now.date():
        raise HTTPException(422, "A vigência do contrato não pode estar encerrada.")
    demand = db.get(Demand, bid.demand_id)
    validate_pricing_unit(demand, bid.pricing_basis)
    per_ton = payload.amount if bid.pricing_basis == "PER_TON" else None
    # PER_TRIP retains the declared trip price; no invented number of trips.
    freight = (
        (per_ton * demand.volume).quantize(Decimal(".01"), rounding=ROUND_HALF_UP)
        if per_ton
        else payload.amount
    )
    if freight <= 0 or freight >= Decimal("1000000000000"):
        raise HTTPException(422, "Valor contratado fora do limite permitido.")
    vehicle = (
        db.get(VehicleType, demand.vehicle_type_id) if demand.vehicle_type_id else None
    )
    snapshot = dict(
        contracting_method="DIRECT",
        source="SHIPPER_RECORDED",
        request_id=str(payload.request_id),
        recorded_by=str(profile.id),
        recorded_at=now.isoformat(),
        justification=payload.justification,
        company_id=str(demand.company_id),
        company_name=db.get(Company, demand.company_id).trade_name,
        carrier_company_id=str(payload.carrier_company_id),
        carrier_branch_id=str(payload.carrier_branch_id),
        carrier_name=db.get(Company, payload.carrier_company_id).trade_name,
        origin=demand.origin,
        destination=demand.destination,
        product=demand.product,
        packaging=demand.packaging,
        unit=demand.unit,
        volume=str(demand.volume),
        freight_value=str(freight),
        price_per_ton=str(per_ton) if per_ton is not None else None,
        pricing_basis=bid.pricing_basis,
        quotation_mode=bid.quotation_mode,
        procurement_type=bid.procurement_type,
        payment_terms=payload.payment_terms,
        adjustment=payload.adjustment,
        vehicle_type=vehicle.name if vehicle else "",
        notes=payload.notes,
    )
    for key in ["origin", "destination"]:
        location_id = getattr(demand, key + "_location_id")
        location = db.get(Location, location_id) if location_id else None
        if location and location.city and location.state:
            snapshot[key + "_municipality"] = f"{location.city}/{location.state}"
    row = Contract(
        id=uuid4(),
        contract_number=allocate(db.connection(), "CTR"),
        company_id=demand.company_id,
        branch_id=demand.branch_id,
        carrier_company_id=payload.carrier_company_id,
        carrier_branch_id=payload.carrier_branch_id,
        demand_id=demand.id,
        bid_id=bid.id,
        contracting_method="DIRECT",
        proposal_id=None,
        bid_selection_id=None,
        pricing_basis=bid.pricing_basis,
        contracted_volume=demand.volume,
        freight_value=freight,
        price_per_ton=per_ton,
        valid_from=payload.valid_from,
        valid_until=payload.valid_until,
        commercial_snapshot=snapshot,
        notes=payload.notes,
        created_by=profile.id,
        **{
            key: getattr(demand, key)
            for key in [
                "origin_location_id",
                "destination_location_id",
                "product_id",
                "packaging_id",
                "unit_id",
                "vehicle_type_id",
            ]
        },
    )
    db.add(row)
    for proposal in db.scalars(
        select(Proposal).where(Proposal.bid_id == bid.id).with_for_update()
    ):
        if proposal.status == "SUBMITTED":
            proposal.status = "NOT_SELECTED"
    bid.status = "AWARDED"
    commit(db)
    db.refresh(row)
    return row
