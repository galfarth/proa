from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app.models.contract import Contract
from app.models.cte import Cte
from app.models.invoice import InvoiceCte
from app.services.contracts import owned_contract
from app.services.contracts import scoped_query as contracts_query
from app.services.financial_pages import cte_page_views
from app.services.quotation import commit
from app.services.quotation_views import fields


def scoped_query(db, profile):
    allowed = contracts_query(db, profile).with_only_columns(Contract.id)
    return select(Cte).where(Cte.contract_id.in_(allowed))


def owned(db, profile, identifier):
    row = db.scalar(scoped_query(db, profile).where(Cte.id == identifier))
    if row is None:
        raise HTTPException(404, "CT-e não encontrado.")
    return row


def view(db, row):
    result = fields(row, " ".join(c.name for c in Cte.__table__.columns))
    contract = db.get(Contract, row.contract_id)
    result["contract_number"] = contract.contract_number
    result.update(
        {
            key: contract.commercial_snapshot.get(key, "")
            for key in ["carrier_name", "company_name", "origin", "destination", "unit"]
        }
    )
    if row.imported_data:
        result.update(
            {key: row.imported_data[key] for key in ["origin", "destination", "unit"]}
        )
    return result


def listing(db, profile, filters):
    query = scoped_query(db, profile).join(Contract, Contract.id == Cte.contract_id)
    for key in [
        "contract_id",
        "carrier_company_id",
        "validation_status",
        "has_divergence",
    ]:
        value = getattr(filters, key)
        if value is not None:
            query = query.where(getattr(Cte, key) == value)
    if filters.unbilled is not None:
        billed = Cte.id.in_(select(InvoiceCte.cte_id))
        query = query.where(~billed if filters.unbilled else billed)
        if filters.unbilled:
            query = query.where(Cte.status == "REGISTERED")
    if filters.company_id:
        query = query.where(
            (
                Cte.carrier_company_id
                if profile.profile_type.value == "CARRIER"
                else Cte.shipper_company_id
            )
            == filters.company_id
        )
    if filters.branch_id:
        col = (
            Contract.branch_id
            if profile.profile_type.value == "SHIPPER"
            else Contract.carrier_branch_id
        )
        query = query.where(col == filters.branch_id)
    if filters.date_from:
        query = query.where(Cte.issue_date >= filters.date_from)
    if filters.date_to:
        query = query.where(Cte.issue_date <= filters.date_to)
    if filters.q:
        query = query.where(
            or_(
                Cte.number.icontains(filters.q, autoescape=True),
                Cte.access_key.icontains(filters.q, autoescape=True),
                Contract.contract_number.icontains(filters.q, autoescape=True),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(
        query.order_by(Cte.created_at.desc(), Cte.id)
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()
    return {
        "items": cte_page_views(db, rows),
        "total": total,
        "page": filters.page,
        "page_size": filters.page_size,
        "counts": {},
    }


def create(db, profile, payload, persist=True):
    contract = owned_contract(db, profile, payload.contract_id, lock=True)
    validate_association(contract, payload)
    row = Cte(
        **payload.model_dump(),
        carrier_company_id=contract.carrier_company_id,
        shipper_company_id=contract.company_id,
        origin_location_id=contract.origin_location_id,
        destination_location_id=contract.destination_location_id,
        created_by=profile.id,
    )
    contract.consumed_volume += payload.volume
    if contract.consumed_volume == contract.contracted_volume:
        contract.status = "COMPLETED"
    db.add(row)
    db.flush()
    if persist:
        commit(db)
        db.refresh(row)
    return row


def validate_association(contract, payload):
    if contract.status != "ACTIVE":
        raise HTTPException(409, "É necessário um contrato ativo.")
    if not contract.valid_from <= payload.issue_date <= contract.valid_until:
        raise HTTPException(422, "Emissão fora da vigência contratada.")
    if payload.volume > contract.contracted_volume - contract.consumed_volume:
        raise HTTPException(409, "Volume excede o saldo do contrato.")
