"""Catalog authorization, validation and transactional mutation."""

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.commercial_code import allocate_catalog_code
from app.models.company import Branch
from app.models.fleet import VehicleImplement
from app.models.master_data import (
    Location,
    Packaging,
    Product,
    Route,
    Unit,
    VehicleType,
)
from app.models.quotation import Bid, Demand
from app.models.user_profile import ProfileType, UserProfile
from app.repositories.quotation import memberships, opportunity_query, proposal_query
from app.services.vehicle_catalog import validate_vehicle_name

MODELS = {
    "locations": Location,
    "products": Product,
    "packagings": Packaging,
    "routes": Route,
    "units": Unit,
    "vehicle-types": VehicleType,
    "vehicle-implements": VehicleImplement,
}
PRIVATE = {"locations", "products", "packagings", "routes"}
CODE_PREFIXES = {
    "locations": "LOC",
    "products": "PRD",
    "packagings": "EMB",
    "routes": "ROT",
    "units": "UNI",
    "vehicle-types": "VTP",
    "vehicle-implements": "IMP",
}


def scoped_members(db: Session, profile: UserProfile, company_id=None, branch_id=None):
    members = list(memberships(db, profile))
    if company_id is not None:
        members = [m for m in members if m.company_id == company_id]
        if not members:
            raise HTTPException(403, "Empresa não autorizada.")
    if branch_id is not None:
        branch = db.get(Branch, branch_id)
        if not branch or not branch.is_active:
            raise HTTPException(403, "Filial não autorizada.")
        members = [
            m
            for m in members
            if m.company_id == branch.company_id
            and (m.branch_id is None or m.branch_id == branch_id)
        ]
        if not members:
            raise HTTPException(403, "Filial não autorizada.")
    return members


def company_access(db, profile, company_id):
    if profile.profile_type != ProfileType.SHIPPER:
        raise HTTPException(403, "Cadastro privado disponível ao Embarcador.")
    scoped_members(db, profile, company_id)


def catalog_query(db, profile, resource, filters):
    model = MODELS[resource]
    query = select(model)
    if resource not in PRIVATE:
        return query
    if profile.profile_type == ProfileType.SHIPPER:
        if filters.company_id is None:
            raise HTTPException(422, "Selecione a empresa do cadastro.")
        company_access(db, profile, filters.company_id)
        scoped_members(db, profile, filters.company_id, filters.branch_id)
        return query.where(model.company_id == filters.company_id)
    if profile.profile_type != ProfileType.CARRIER or not filters.context:
        raise HTTPException(403, "Catálogo privado não autorizado.")
    members = scoped_members(db, profile, filters.company_id, filters.branch_id)
    if filters.context == "opportunities":
        visible = opportunity_query(members).with_only_columns(Bid.demand_id)
    else:
        visible = proposal_query(members).with_only_columns(Demand.id)
    demand_ids = visible.distinct()
    fields = {
        "locations": [Demand.origin_location_id, Demand.destination_location_id],
        "products": [Demand.product_id],
        "packagings": [Demand.packaging_id],
        "routes": [Demand.route_id],
    }[resource]
    return query.where(
        or_(
            *[
                model.id.in_(select(field).where(Demand.id.in_(demand_ids)))
                for field in fields
            ]
        )
    )


def list_records(db, profile, resource, filters):
    model = MODELS[resource]
    query = catalog_query(db, profile, resource, filters)
    if filters.q:
        query = query.where(
            or_(
                model.name.icontains(filters.q, autoescape=True),
                model.code.icontains(filters.q, autoescape=True),
            )
        )
    if filters.active is not None:
        query = query.where(model.is_active == filters.active)
    if resource == "routes":
        for field in ["origin_location_id", "destination_location_id"]:
            if getattr(filters, field) is not None:
                query = query.where(getattr(model, field) == getattr(filters, field))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(
        query.order_by(model.name, model.id)
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()
    return dict(items=rows, total=total, page=filters.page, page_size=filters.page_size)


def get_record(db, profile, resource, record_id, filters):
    model = MODELS[resource]
    if resource in PRIVATE and profile.profile_type == ProfileType.SHIPPER:
        row = db.get(model, record_id)
        if not row:
            raise HTTPException(404, "Cadastro não encontrado.")
        if filters.company_id and row.company_id != filters.company_id:
            raise HTTPException(404, "Cadastro não encontrado.")
        try:
            company_access(db, profile, row.company_id)
        except HTTPException:
            raise HTTPException(404, "Cadastro não encontrado.") from None
        return row
    row = db.scalar(
        catalog_query(db, profile, resource, filters).where(model.id == record_id)
    )
    if not row:
        raise HTTPException(404, "Cadastro não encontrado.")
    return row


def reference(db, model, record_id, company_id=None, active=True):
    row = db.get(model, record_id) if record_id else None
    if row is None or (company_id is not None and row.company_id != company_id):
        raise HTTPException(422, "Referência inválida para a empresa selecionada.")
    if active and not row.is_active:
        raise HTTPException(422, "Selecione um cadastro ativo.")
    return row


def validate_links(db, resource, values, changed=None):
    company_id = values.get("company_id")
    links = {
        "products": [
            ("default_unit_id", Unit, None),
            ("default_packaging_id", Packaging, company_id),
        ],
        "routes": [
            ("origin_location_id", Location, company_id),
            ("destination_location_id", Location, company_id),
        ],
    }.get(resource, [])
    for field, model, company in links:
        if values.get(field):
            reference(
                db,
                model,
                values[field],
                company,
                active=changed is None
                or field in changed
                or values.get("is_active")
                and "is_active" in changed,
            )


def save_record(db, profile, resource, values, row=None):
    if resource in PRIVATE:
        company_access(db, profile, row.company_id if row else values["company_id"])
        if row and "company_id" in values and values["company_id"] != row.company_id:
            raise HTTPException(
                422, "Não é possível transferir cadastro entre empresas."
            )
    elif profile.profile_type != ProfileType.ADMIN:
        raise HTTPException(403, "Cadastro global mantido pela Administração.")
    if row and resource == "units":
        for field in ["code", "symbol", "measurement_dimension", "decimal_precision"]:
            if field in values and values[field] != getattr(row, field):
                raise HTTPException(
                    409, "A semântica da unidade é estável. Cadastre uma nova unidade."
                )
    if row and "code" in values and values["code"] != row.code:
        raise HTTPException(409, "O código do cadastro é permanente.")
    # `code` remains accepted for compatibility with older clients, but never
    # controls allocation. The backend owns this identifier on every create.
    values.pop("code", None)
    complete = (
        {c.name: getattr(row, c.name) for c in row.__table__.columns} if row else {}
    ) | values
    if resource == "vehicle-types":
        validate_vehicle_name(db, complete["name"], row.id if row else None)
    validate_links(db, resource, complete, set(values) if row else None)
    if row is None:
        scope = str(values["company_id"]) if resource in PRIVATE else "GLOBAL"
        values["code"] = allocate_catalog_code(
            db.connection(), CODE_PREFIXES[resource], scope
        )
        row = MODELS[resource](
            **values, **({"created_by": profile.id} if resource in PRIVATE else {})
        )
        db.add(row)
    else:
        for field, value in values.items():
            setattr(row, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "Código duplicado ou cadastro referenciado por uma operação."
        ) from None
    db.refresh(row)
    return row


DEMAND_REFERENCES = {
    "required_implement_id": (VehicleImplement, None),
    "origin_location_id": (Location, "origin"),
    "destination_location_id": (Location, "destination"),
    "product_id": (Product, "product"),
    "packaging_id": (Packaging, "packaging"),
    "unit_id": (Unit, "unit"),
    "vehicle_type_id": (VehicleType, None),
    "route_id": (Route, None),
}
REQUIRED_DEMAND_IDS = [
    "origin_location_id",
    "destination_location_id",
    "product_id",
    "packaging_id",
    "unit_id",
]


def resolve_demand(db, values, *, creating=False, changed=None):
    if creating and any(not values.get(field) for field in REQUIRED_DEMAND_IDS):
        raise HTTPException(
            422, "Selecione origem, destino, produto, embalagem e unidade cadastrados."
        )
    for field, (model, label) in DEMAND_REFERENCES.items():
        if not values.get(field):
            continue
        selected = changed is None or field in changed
        row = reference(
            db,
            model,
            values[field],
            values["company_id"]
            if model in (Location, Product, Packaging, Route)
            else None,
            active=selected,
        )
        if label and selected:
            if model is Unit:
                symbols = {"t": "t", "kg": "kg", "un": "un"}
                symbol = row.symbol.strip().lower()
                if symbol not in symbols:
                    raise HTTPException(
                        422, "Unidade ainda não suportada pelo fluxo de cotação."
                    )
                values[label] = symbols[symbol]
            else:
                values[label] = row.name
    if values.get("route_id"):
        route = db.get(Route, values["route_id"])
        if route.origin_location_id != values.get(
            "origin_location_id"
        ) or route.destination_location_id != values.get("destination_location_id"):
            raise HTTPException(
                422, "Origem e destino incompatíveis com a rota selecionada."
            )
    return values
