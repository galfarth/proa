from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_profile
from app.db.session import get_db_session
from app.models.commercial_code import allocate_catalog_code
from app.models.operational_registry import (
    BusinessPartner,
    PartnerAddress,
    Recipient,
    Warehouse,
    WarehouseSupplier,
)
from app.models.user_profile import UserProfile
from app.schemas.operational_registry import (
    AddressInput,
    AddressOutput,
    PartnerInput,
    PartnerOutput,
    RecipientInput,
    RecipientOutput,
    WarehouseInput,
    WarehouseOutput,
)
from app.services import customer_locations
from app.services.master_data import company_access

router = APIRouter(prefix="/operational", tags=["operational-registry"])
DB = Annotated[Session, Depends(get_db_session)]
Current = Annotated[UserProfile, Depends(get_current_profile)]


def _commit(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Cadastro duplicado ou vínculo inválido.") from None


def _scope(db, profile, company_id):
    company_access(db, profile, company_id)


def _partner(db, company_id, partner_id):
    row = db.get(BusinessPartner, partner_id)
    if not row or row.company_id != company_id:
        raise HTTPException(422, "Parceiro inválido para a empresa.")
    return row


def _owned(db, model, profile, record_id):
    row = db.get(model, record_id)
    if not row:
        raise HTTPException(404, "Cadastro não encontrado.")
    _scope(db, profile, row.company_id)
    return row


def _validated_patch(schema: type[BaseModel], row, payload: dict):
    current = {field: getattr(row, field) for field in schema.model_fields}
    try:
        return schema.model_validate(current | payload)
    except ValidationError as exc:
        raise RequestValidationError(exc.errors()) from exc


def _apply(row, validated: BaseModel, payload: dict, *, aliases=None):
    aliases = aliases or {}
    values = validated.model_dump(include=set(payload))
    values.pop("company_id", None)
    for field, value in values.items():
        setattr(row, aliases.get(field, field), value)


@router.get("/partners", response_model=list[PartnerOutput])
def list_partners(
    db: DB, profile: Current, company_id: UUID, q: str = Query("", max_length=200)
):
    _scope(db, profile, company_id)
    query = select(BusinessPartner).where(BusinessPartner.company_id == company_id)
    if q:
        query = query.where(BusinessPartner.name.icontains(q, autoescape=True))
    return db.scalars(query.order_by(BusinessPartner.name, BusinessPartner.id)).all()


@router.post("/partners", response_model=PartnerOutput, status_code=201)
def create_partner(payload: PartnerInput, db: DB, profile: Current):
    _scope(db, profile, payload.company_id)
    exists = db.scalar(
        select(BusinessPartner.id).where(
            BusinessPartner.company_id == payload.company_id,
            func.lower(BusinessPartner.name) == payload.name.lower(),
        )
    )
    if exists:
        raise HTTPException(409, "Já existe parceiro com este nome na empresa.")
    if payload.tax_id and db.scalar(
        select(BusinessPartner.id).where(
            BusinessPartner.company_id == payload.company_id,
            BusinessPartner.tax_id == payload.tax_id,
        )
    ):
        raise HTTPException(409, "Já existe parceiro com este CNPJ na empresa.")
    row = BusinessPartner(
        **payload.model_dump(),
        code=allocate_catalog_code(db.connection(), "PAR", str(payload.company_id)),
    )
    db.add(row)
    _commit(db)
    db.refresh(row)
    return row


@router.patch("/partners/{record_id}", response_model=PartnerOutput)
def update_partner(record_id: UUID, payload: dict, db: DB, profile: Current):
    row = _owned(db, BusinessPartner, profile, record_id)
    validated = _validated_patch(PartnerInput, row, payload)
    if validated.tax_id and db.scalar(
        select(BusinessPartner.id).where(
            BusinessPartner.company_id == row.company_id,
            BusinessPartner.tax_id == validated.tax_id,
            BusinessPartner.id != row.id,
        )
    ):
        raise HTTPException(409, "Já existe parceiro com este CNPJ na empresa.")
    _apply(row, validated, payload)
    customer_locations.sync_partner(db, row, profile.id)
    _commit(db)
    db.refresh(row)
    return row


@router.post("/recipients", response_model=RecipientOutput, status_code=201)
def create_recipient(payload: RecipientInput, db: DB, profile: Current):
    _scope(db, profile, payload.company_id)
    _partner(db, payload.company_id, payload.partner_id)
    row = Recipient(
        **payload.model_dump(),
        code=allocate_catalog_code(db.connection(), "DST", str(payload.company_id)),
    )
    db.add(row)
    _commit(db)
    db.refresh(row)
    return row


@router.patch("/recipients/{record_id}", response_model=RecipientOutput)
def update_recipient(record_id: UUID, payload: dict, db: DB, profile: Current):
    row = _owned(db, Recipient, profile, record_id)
    validated = _validated_patch(RecipientInput, row, payload)
    _partner(db, row.company_id, validated.partner_id)
    _apply(row, validated, payload)
    _commit(db)
    db.refresh(row)
    return row


@router.get("/recipients", response_model=list[RecipientOutput])
def list_recipients(
    db: DB,
    profile: Current,
    company_id: UUID,
    partner_id: UUID | None = None,
):
    _scope(db, profile, company_id)
    query = select(Recipient).where(Recipient.company_id == company_id)
    if partner_id:
        query = query.where(Recipient.partner_id == partner_id)
    return db.scalars(query.order_by(Recipient.name, Recipient.id)).all()


@router.post("/addresses", response_model=AddressOutput, status_code=201)
def create_address(payload: AddressInput, db: DB, profile: Current):
    _scope(db, profile, payload.company_id)
    _partner(db, payload.company_id, payload.partner_id)
    if payload.recipient_id:
        recipient = db.get(Recipient, payload.recipient_id)
        if (
            not recipient
            or recipient.company_id != payload.company_id
            or recipient.partner_id != payload.partner_id
        ):
            raise HTTPException(422, "Destinatário inválido para o parceiro.")
    values = payload.model_dump()
    values["name"] = values.pop("location_name")
    row = PartnerAddress(
        **values,
        code=allocate_catalog_code(db.connection(), "END", str(payload.company_id)),
    )
    db.add(row)
    db.flush()
    customer_locations.sync_address(
        db, row, db.get(BusinessPartner, row.partner_id), profile.id
    )
    _commit(db)
    db.refresh(row)
    return row


@router.patch("/addresses/{record_id}", response_model=AddressOutput)
def update_address(record_id: UUID, payload: dict, db: DB, profile: Current):
    row = _owned(db, PartnerAddress, profile, record_id)
    validated = _validated_patch(AddressInput, row, payload)
    _partner(db, row.company_id, validated.partner_id)
    if validated.recipient_id:
        recipient = db.get(Recipient, validated.recipient_id)
        if (
            not recipient
            or recipient.company_id != row.company_id
            or recipient.partner_id != validated.partner_id
        ):
            raise HTTPException(422, "Destinatário inválido para o parceiro.")
    _apply(row, validated, payload, aliases={"location_name": "name"})
    customer_locations.sync_address(
        db, row, db.get(BusinessPartner, row.partner_id), profile.id
    )
    _commit(db)
    db.refresh(row)
    return row


@router.get("/addresses", response_model=list[AddressOutput])
def list_addresses(
    db: DB,
    profile: Current,
    company_id: UUID,
    partner_id: UUID | None = None,
):
    _scope(db, profile, company_id)
    query = select(PartnerAddress).where(PartnerAddress.company_id == company_id)
    if partner_id:
        query = query.where(PartnerAddress.partner_id == partner_id)
    return db.scalars(query.order_by(PartnerAddress.name, PartnerAddress.id)).all()


@router.get("/warehouses", response_model=list[WarehouseOutput])
def list_warehouses(db: DB, profile: Current, company_id: UUID):
    _scope(db, profile, company_id)
    return db.scalars(
        select(Warehouse)
        .where(Warehouse.company_id == company_id)
        .order_by(Warehouse.name)
    ).all()


@router.post("/warehouses", response_model=WarehouseOutput, status_code=201)
def create_warehouse(payload: WarehouseInput, db: DB, profile: Current):
    _scope(db, profile, payload.company_id)
    if payload.operator_partner_id:
        _partner(db, payload.company_id, payload.operator_partner_id)
    values = payload.model_dump(exclude={"supplier_ids"})
    row = Warehouse(
        **values,
        code=allocate_catalog_code(db.connection(), "ARM", str(payload.company_id)),
    )
    for supplier_id in payload.supplier_ids:
        supplier = _partner(db, payload.company_id, supplier_id)
        if "SUPPLIER" not in supplier.roles:
            raise HTTPException(
                422, "O parceiro selecionado não está cadastrado como fornecedor."
            )
        row.supplier_links.append(
            WarehouseSupplier(supplier_id=supplier_id, company_id=payload.company_id)
        )
    db.add(row)
    customer_locations.sync_warehouse(db, row, profile.id)
    _commit(db)
    db.refresh(row)
    return row


@router.patch("/warehouses/{record_id}", response_model=WarehouseOutput)
def update_warehouse(record_id: UUID, payload: dict, db: DB, profile: Current):
    row = _owned(db, Warehouse, profile, record_id)
    validated = _validated_patch(WarehouseInput, row, payload)
    if validated.operator_partner_id:
        _partner(db, row.company_id, validated.operator_partner_id)
    if "supplier_ids" in payload:
        row.supplier_links.clear()
        for supplier_id in validated.supplier_ids:
            supplier = _partner(db, row.company_id, supplier_id)
            if "SUPPLIER" not in supplier.roles:
                raise HTTPException(
                    422,
                    "O parceiro selecionado não está cadastrado como fornecedor.",
                )
            row.supplier_links.append(
                WarehouseSupplier(supplier_id=supplier_id, company_id=row.company_id)
            )
    values = {key: value for key, value in payload.items() if key != "supplier_ids"}
    _apply(row, validated, values)
    customer_locations.sync_warehouse(db, row, profile.id)
    _commit(db)
    db.refresh(row)
    return row
