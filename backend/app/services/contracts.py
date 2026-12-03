from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import and_, case, func, or_, select

from app.models.bid_selection import BidSelection
from app.models.commercial_code import allocate
from app.models.company import Company
from app.models.contract import Contract
from app.models.master_data import Location
from app.models.quotation import Demand, Proposal
from app.repositories.quotation import memberships, tenant_condition
from app.services.quotation import commit, owned_bid
from app.services.quotation_views import fields
from app.services.sorting import ordering, rank


def contract_status():
    return case(
        (
            and_(
                Contract.status == "ACTIVE",
                Contract.valid_until < datetime.now(UTC).date(),
            ),
            "EXPIRED",
        ),
        else_=Contract.status,
    )


def scoped_query(db, profile):
    members = memberships(db, profile)
    if profile.profile_type.value == "SHIPPER":
        condition = tenant_condition(members, Contract.company_id, Contract.branch_id)
    elif profile.profile_type.value == "CARRIER":
        condition = tenant_condition(
            members, Contract.carrier_company_id, Contract.carrier_branch_id
        )
    else:
        raise HTTPException(403, "Perfil sem acesso operacional.")
    return select(Contract).where(condition)


def owned_contract(db, profile, contract_id, lock=False):
    query = scoped_query(db, profile).where(Contract.id == contract_id)
    if lock:
        query = query.with_for_update()
    row = db.scalar(query)
    if row is None:
        raise HTTPException(404, "Contrato não encontrado.")
    return row


def view(row):
    result = fields(row, " ".join(c.name for c in Contract.__table__.columns))
    snap = row.commercial_snapshot
    result.update(
        {
            key: snap.get(key, "")
            for key in [
                "company_name",
                "carrier_name",
                "origin",
                "destination",
                "product",
                "unit",
            ]
        }
    )
    result["remaining_volume"] = str(row.contracted_volume - row.consumed_volume)
    if row.status == "ACTIVE" and row.valid_until < datetime.now(UTC).date():
        result["status"] = "EXPIRED"
    return result


def party_name(profile):
    """The other side of the contract, as shown to ``profile``."""
    key = "carrier_name" if profile.profile_type.value == "SHIPPER" else "company_name"
    return Contract.commercial_snapshot[key].as_string()


def sort_columns(profile):
    snapshot = Contract.commercial_snapshot
    return {
        "code": Contract.contract_number,
        "company": party_name(profile),
        "route": (snapshot["origin"].as_string(), snapshot["destination"].as_string()),
        "volume": Contract.contracted_volume,
        "balance": Contract.contracted_volume - Contract.consumed_volume,
        "validity": Contract.valid_until,
        "status": rank(
            contract_status(),
            ["DRAFT", "ACTIVE", "COMPLETED", "EXPIRED", "CANCELLED"],
        ),
    }


def listing(db, profile, filters):
    query = scoped_query(db, profile)
    for key in ["company_id", "carrier_company_id", "product_id"]:
        if value := getattr(filters, key):
            query = query.where(getattr(Contract, key) == value)
    if filters.branch_id:
        column = (
            Contract.branch_id
            if profile.profile_type.value == "SHIPPER"
            else Contract.carrier_branch_id
        )
        query = query.where(column == filters.branch_id)
    if filters.status:
        query = query.where(contract_status() == filters.status)
    if filters.q:
        query = query.where(
            or_(
                Contract.contract_number.icontains(filters.q, autoescape=True),
                Contract.commercial_snapshot["carrier_name"]
                .as_string()
                .icontains(filters.q, autoescape=True),
                Contract.commercial_snapshot["company_name"]
                .as_string()
                .icontains(filters.q, autoescape=True),
            )
        )
    if filters.product:
        query = query.where(
            Contract.commercial_snapshot["product"]
            .as_string()
            .icontains(filters.product, autoescape=True)
        )
    if filters.route:
        query = query.where(
            or_(
                Contract.commercial_snapshot["origin"]
                .as_string()
                .icontains(filters.route, autoescape=True),
                Contract.commercial_snapshot["destination"]
                .as_string()
                .icontains(filters.route, autoescape=True),
            )
        )
    if filters.date_from:
        query = query.where(Contract.valid_until >= filters.date_from)
    if filters.date_to:
        query = query.where(Contract.valid_from <= filters.date_to)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(
        query.order_by(
            *ordering(
                filters.sort,
                sort_columns(profile),
                Contract.created_at.desc(),
                Contract.id,
            )
        )
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()
    return {
        "items": [view(r) for r in rows],
        "total": total,
        "page": filters.page,
        "page_size": filters.page_size,
        "counts": {},
    }


def from_selection(db, profile, selection_id):
    selection = db.get(BidSelection, selection_id)
    if selection is None:
        raise HTTPException(404, "Seleção não encontrada.")
    bid = owned_bid(db, profile, selection.bid_id, lock=True)
    db.refresh(selection)
    existing = db.scalar(
        select(Contract).where(Contract.bid_selection_id == selection.id)
    )
    if existing:
        return existing
    if selection.reversed_at is not None or bid.status != "AWARDED":
        raise HTTPException(409, "Seleção sem validade para contratação.")
    proposal = db.get(Proposal, selection.proposal_id)
    if proposal.status != "SELECTED":
        raise HTTPException(409, "A proposta não está selecionada.")
    demand = db.get(Demand, bid.demand_id)
    snap = dict(selection.decision_snapshot)
    snap.update(
        company_name=db.get(Company, demand.company_id).trade_name,
        origin=demand.origin,
        destination=demand.destination,
        product=demand.product,
        packaging=demand.packaging,
        payment_terms=demand.payment_terms,
        adjustment=demand.adjustment,
    )
    for key in ["origin", "destination"]:
        location = (
            db.get(Location, getattr(demand, key + "_location_id"))
            if getattr(demand, key + "_location_id")
            else None
        )
        if location and location.city and location.state:
            snap[key + "_municipality"] = f"{location.city}/{location.state}"
    identifier = uuid4()
    row = Contract(
        id=identifier,
        contract_number=allocate(db.connection(), "CTR"),
        company_id=demand.company_id,
        branch_id=demand.branch_id,
        carrier_company_id=UUID(snap["carrier_company_id"]),
        carrier_branch_id=proposal.carrier_branch_id,
        demand_id=demand.id,
        bid_id=bid.id,
        proposal_id=proposal.id,
        bid_selection_id=selection.id,
        pricing_basis=snap.get("pricing_basis", "TOTAL"),
        contracted_volume=Decimal(snap.get("volume", str(demand.volume))),
        freight_value=Decimal(snap["freight_value"]),
        price_per_ton=Decimal(snap["price_per_ton"])
        if snap.get("price_per_ton")
        else None,
        valid_from=demand.loading_date,
        valid_until=demand.loading_end_date,
        commercial_snapshot=snap,
        created_by=profile.id,
        **{
            key: getattr(demand, key)
            for key in [
                "origin_location_id",
                "destination_location_id",
                "product_id",
                "packaging_id",
                "unit_id",
            ]
        },
        vehicle_type_id=UUID(snap["vehicle_type_id"])
        if snap.get("vehicle_type_id")
        else None,
    )
    db.add(row)
    commit(db)
    db.refresh(row)
    return row


def patch(db, profile, contract_id, payload):
    row = owned_contract(db, profile, contract_id, lock=True)
    if row.status != "DRAFT":
        raise HTTPException(409, "Somente contrato em rascunho pode ser editado.")
    for key, value in payload.model_dump().items():
        setattr(row, key, value)
    commit(db)
    return row


def activate(db, profile, contract_id):
    row = owned_contract(db, profile, contract_id, lock=True)
    if row.status in {"ACTIVE", "COMPLETED"}:
        return row
    if row.status != "DRAFT" or row.valid_until < datetime.now(UTC).date():
        raise HTTPException(409, "Contrato não pode ser ativado.")
    row.status = "ACTIVE"
    # No fiscal CT-e integration: activation records the operational CT-e.
    from app.services.generated_ctes import generate_for_contract

    generate_for_contract(db, profile, row)
    commit(db)
    return row


def cancel(db, profile, contract_id, reason):
    row = owned_contract(db, profile, contract_id, lock=True)
    from app.services.generated_ctes import replaceable

    # The CT-es PROA generated at activation do not represent a real operation
    # while unbilled: they are cancelled together with the contract.
    generated = replaceable(db, row.id) if row.status in {"ACTIVE", "COMPLETED"} else []
    if generated and sum(cte.volume for cte in generated) == row.consumed_volume:
        for cte in generated:
            cte.status = "CANCELLED"
        row.consumed_volume = 0
        row.status = "ACTIVE"
    if row.status not in {"DRAFT", "ACTIVE"} or row.consumed_volume > 0:
        raise HTTPException(
            409, "Contrato com operação ou encerrado não pode ser cancelado."
        )
    row.status, row.cancellation_reason = "CANCELLED", reason
    commit(db)
    return row


def route_reference(snapshot, key):
    return snapshot.get(key + "_municipality") or snapshot.get(key, "")
