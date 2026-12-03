from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.company import Branch, Company
from app.models.master_data import VehicleType
from app.models.quotation import Bid, BidCarrier, Demand, Proposal
from app.models.user_profile import UserProfile
from app.repositories.quotation import demand_query, memberships, opportunity_query
from app.schemas.quotation import BidInput, DemandInput, DemandPatch, ProposalInput
from app.services.master_data import DEMAND_REFERENCES, reference, resolve_demand


def utc(value: datetime):
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def commit(db: Session):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "Registro duplicado ou vínculo inválido. Atualize a página."
        ) from None


def owned_demand(db: Session, profile: UserProfile, demand_id: UUID, lock=False):
    query = demand_query(memberships(db, profile)).where(Demand.id == demand_id)
    if lock:
        query = query.with_for_update(of=Demand)
    row = db.scalar(query)
    if row is None:
        raise HTTPException(404, "Demanda não encontrada.")
    return row


def owned_bid(db: Session, profile: UserProfile, bid_id: UUID, lock=False):
    bid = db.get(Bid, bid_id)
    if bid is None:
        raise HTTPException(404, "Bid não encontrado.")
    owned_demand(db, profile, bid.demand_id, lock=lock)
    if lock:
        db.refresh(bid, with_for_update=True)
    return bid


def opportunity(db: Session, profile: UserProfile, bid_id: UUID):
    row = db.scalar(opportunity_query(memberships(db, profile)).where(Bid.id == bid_id))
    if row is None:
        raise HTTPException(404, "Oportunidade não encontrada.")
    return row


def create_demand(db: Session, profile: UserProfile, payload: DemandInput):
    members = memberships(db, profile)
    if not any(
        m.company_id == payload.company_id
        and (m.branch_id is None or m.branch_id == payload.branch_id)
        for m in members
    ):
        raise HTTPException(403, "Empresa/filial não autorizada.")
    branch = db.get(Branch, payload.branch_id)
    if (
        branch is None
        or not branch.is_active
        or branch.company_id != payload.company_id
    ):
        raise HTTPException(403, "Empresa/filial não autorizada.")
    row = Demand(
        **resolve_demand(db, payload.model_dump(), creating=True), created_by=profile.id
    )
    db.add(row)
    commit(db)
    db.refresh(row)
    return row


def patch_demand(
    db: Session, profile: UserProfile, demand_id: UUID, payload: DemandPatch
):
    row = owned_demand(db, profile, demand_id, lock=True)
    if row.status != "DRAFT":
        raise HTTPException(
            409, "Uma demanda publicada não pode ser alterada nesta fase."
        )
    changes = payload.model_dump(exclude_unset=True)
    for field, (_, label) in DEMAND_REFERENCES.items():
        if label in changes and getattr(row, field) is not None:
            raise HTTPException(422, "Altere o cadastro selecionado pelo ID.")
    for field in [
        "origin_location_id",
        "destination_location_id",
        "product_id",
        "packaging_id",
        "unit_id",
    ]:
        if (
            field in changes
            and changes[field] is None
            and getattr(row, field) is not None
        ):
            raise HTTPException(422, "Selecione um cadastro válido.")
    current = {field: getattr(row, field) for field in DemandInput.model_fields}
    try:
        validated = DemandInput.model_validate(
            resolve_demand(db, current | changes, changed=set(changes))
        )
    except ValidationError:
        raise HTTPException(422, "Campos da demanda inválidos.") from None
    for key in set(changes) | {
        label
        for field, (_, label) in DEMAND_REFERENCES.items()
        if field in changes and label
    }:
        setattr(row, key, getattr(validated, key))
    commit(db)
    return row


def validate_pricing_unit(demand: Demand, pricing_basis: str) -> None:
    if pricing_basis == "PER_TON" and demand.unit != "t":
        raise HTTPException(
            422,
            "Cotação por tonelada exige volume em toneladas (t). "
            "Para esta unidade, utilize valor total ou por viagem; "
            "não há conversão automática de litros, sacos ou quilogramas.",
        )


def validate_deadline(deadline: datetime, demand: Demand):
    """Proposals close in the future and no later than the first loading day."""
    last_day = utc(deadline).astimezone(ZoneInfo("America/Sao_Paulo")).date()
    if utc(deadline) <= datetime.now(UTC):
        raise HTTPException(422, "O prazo para propostas deve ser futuro.")
    if last_day > demand.loading_date:
        raise HTTPException(
            422,
            "O prazo para propostas deve ser até a data de início do carregamento "
            f"({demand.loading_date:%d/%m/%Y}).",
        )


def create_bid(db: Session, profile: UserProfile, demand_id: UUID, payload: BidInput):
    row = owned_demand(db, profile, demand_id, lock=True)
    validate_pricing_unit(row, payload.pricing_basis)
    now = datetime.now(UTC)
    validate_deadline(payload.deadline, row)
    bids = db.scalars(select(Bid).where(Bid.demand_id == row.id)).all()
    if any(
        b.status == "DRAFT" or (b.status == "OPEN" and utc(b.deadline) > now)
        for b in bids
    ):
        raise HTTPException(
            409, "Já existe uma rodada em rascunho ou aberta para esta demanda."
        )
    carriers = db.scalars(
        select(Company.id).where(
            Company.id.in_(payload.carrier_company_ids),
            Company.company_type == "CARRIER",
            Company.is_active.is_(True),
        )
    ).all()
    if len(carriers) != len(payload.carrier_company_ids):
        raise HTTPException(422, "Selecione somente transportadoras ativas.")
    bid = Bid(
        demand_id=row.id,
        round_number=max((b.round_number for b in bids), default=0) + 1,
        deadline=payload.deadline,
        notes=payload.notes,
        quotation_mode=payload.quotation_mode,
        pricing_basis=payload.pricing_basis,
        procurement_type=payload.procurement_type,
        created_by=profile.id,
    )
    db.add(bid)
    db.flush()
    db.add_all(
        [BidCarrier(bid_id=bid.id, carrier_company_id=carrier) for carrier in carriers]
    )
    commit(db)
    db.refresh(bid)
    return bid


def publish_bid(db: Session, profile: UserProfile, bid_id: UUID):
    bid = owned_bid(db, profile, bid_id, lock=True)
    if bid.status != "DRAFT":
        return bid  # Idempotent: never republishes or reopens an existing round.
    now = datetime.now(UTC)
    row = db.get(Demand, bid.demand_id)
    validate_pricing_unit(row, bid.pricing_basis)
    resolve_demand(
        db, {field: getattr(row, field) for field in DemandInput.model_fields}
    )
    if utc(bid.deadline) <= now or row.loading_end_date < now.date():
        raise HTTPException(
            409, "Prazo vencido. Crie uma nova cotação com datas futuras."
        )
    validate_deadline(bid.deadline, row)
    invited = db.scalar(
        select(func.count())
        .select_from(BidCarrier)
        .join(Company, Company.id == BidCarrier.carrier_company_id)
        .where(
            BidCarrier.bid_id == bid.id,
            Company.is_active.is_(True),
            Company.company_type == "CARRIER",
        )
    )
    if not invited:
        raise HTTPException(409, "Nenhuma transportadora ativa selecionada.")
    bid.status = "OPEN"
    bid.publication_date = now
    row.status = "QUOTATION"
    commit(db)
    return bid


def submit_proposal(
    db: Session, profile: UserProfile, bid_id: UUID, payload: ProposalInput
):
    opportunity(db, profile, bid_id)
    bid = db.scalar(select(Bid).where(Bid.id == bid_id).with_for_update())
    now = datetime.now(UTC)
    if bid.status != "OPEN" or utc(bid.deadline) <= now:
        raise HTTPException(409, "Esta rodada não aceita mais propostas.")
    member = next(
        (m for m in memberships(db, profile) if m.id == payload.membership_id), None
    )
    if member is None or (
        member.branch_id is not None and member.branch_id != payload.carrier_branch_id
    ):
        raise HTTPException(403, "Vínculo empresarial não autorizado.")
    branch = db.get(Branch, payload.carrier_branch_id)
    if branch is None or not branch.is_active or branch.company_id != member.company_id:
        raise HTTPException(403, "Filial não autorizada.")
    invitation = db.scalar(
        select(BidCarrier).where(
            BidCarrier.bid_id == bid.id,
            BidCarrier.carrier_company_id == member.company_id,
        )
    )
    if invitation is None:
        raise HTTPException(403, "A empresa não foi convidada para esta rodada.")
    demand = db.get(Demand, bid.demand_id)
    validate_pricing_unit(demand, bid.pricing_basis)
    if payload.validity_date < now.date() + timedelta(
        days=demand.minimum_validity_days
    ):
        raise HTTPException(422, "Validade inferior ao mínimo exigido pelo embarcador.")
    if (
        not demand.loading_date
        <= payload.loading_availability
        <= demand.loading_end_date
    ):
        raise HTTPException(422, "Disponibilidade fora da janela de carregamento.")
    value = (
        (payload.freight_value / demand.volume).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        if demand.unit == "t"
        else None
    )
    if value is not None and (value <= 0 or value >= Decimal("1000000000000")):
        raise HTTPException(422, "Preço por tonelada fora dos limites monetários.")
    from app.services.fleet_compatibility import assess

    assessment = assess(db, profile, bid_id, payload)
    if assessment["status"] == "INCOMPATIBLE":
        raise HTTPException(422, "Frota incompatível com os requisitos da operação.")
    if assessment["requires_acknowledgment"] and not payload.compatibility_acknowledged:
        raise HTTPException(
            422, "Confirme a conferência das restrições não verificadas."
        )
    assessment["acknowledged_by"] = (
        str(profile.id) if payload.compatibility_acknowledged else None
    )
    proposal_values = payload.model_dump(
        exclude={
            "membership_id",
            "compatibility_acknowledged",
            "other_vehicle_type_ids",
        }
    )
    proposal_values["compatibility_snapshot"] = assessment
    vehicles = [payload.vehicle_type_id, *payload.other_vehicle_type_ids]
    proposal_values["vehicle_type"] = " + ".join(
        reference(db, VehicleType, vehicle).name
        for vehicle in dict.fromkeys(vehicles)
        if vehicle
    )
    if len(proposal_values["vehicle_type"]) > 160:
        raise HTTPException(422, "Selecione menos tipos de veículo.")
    proposal = Proposal(
        **proposal_values,
        bid_id=bid.id,
        carrier_company_id=member.company_id,
        submitted_by=profile.id,
        price_per_ton=value,
    )
    db.add(proposal)
    commit(db)
    db.refresh(proposal)
    return proposal


def update_bid(db: Session, profile: UserProfile, bid_id: UUID, payload: BidInput):
    bid = owned_bid(db, profile, bid_id, lock=True)
    if bid.status != "DRAFT":
        raise HTTPException(409, "Somente uma rodada em rascunho pode ser alterada.")
    demand = db.get(Demand, bid.demand_id)
    validate_pricing_unit(demand, payload.pricing_basis)
    validate_deadline(payload.deadline, demand)
    carriers = db.scalars(
        select(Company.id).where(
            Company.id.in_(payload.carrier_company_ids),
            Company.company_type == "CARRIER",
            Company.is_active.is_(True),
        )
    ).all()
    if len(carriers) != len(payload.carrier_company_ids):
        raise HTTPException(422, "Selecione somente transportadoras ativas.")
    db.execute(delete(BidCarrier).where(BidCarrier.bid_id == bid.id))
    db.add_all([BidCarrier(bid_id=bid.id, carrier_company_id=c) for c in carriers])
    bid.deadline, bid.notes = payload.deadline, payload.notes
    bid.quotation_mode = payload.quotation_mode
    bid.pricing_basis = payload.pricing_basis
    bid.procurement_type = payload.procurement_type
    commit(db)
    return bid
