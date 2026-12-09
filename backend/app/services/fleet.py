from fastapi import HTTPException
from sqlalchemy import select

from app.models.fleet import FleetCapability, VehicleImplement
from app.models.master_data import VehicleType
from app.models.user_profile import ProfileType
from app.services.administration import company_access, log
from app.services.quotation import commit
from app.services.quotation_views import fields
from app.services.vehicle_capacity import require_plausible_capacity


def access(db, profile, company_id):
    if profile.profile_type not in {ProfileType.CARRIER, ProfileType.ADMIN}:
        raise HTTPException(403, "Frota disponível à própria transportadora.")
    company = company_access(db, profile, company_id)
    if company.company_type != "CARRIER" or not company.is_active:
        raise HTTPException(422, "Transportadora indisponível.")


def owned(db, model, company_id, identifier):
    row = db.scalar(
        select(model).where(model.id == identifier, model.company_id == company_id)
    )
    if row is None:
        raise HTTPException(404, "Registro não encontrado nesta transportadora.")
    return row


def view(db, row):
    data = fields(
        row, " ".join(c.name for c in row.__table__.columns if c.name != "created_by")
    )
    if isinstance(row, FleetCapability):
        data["vehicle_type_name"] = db.get(VehicleType, row.vehicle_type_id).name
        data["implement_name"] = (
            db.get(VehicleImplement, row.implement_id).name
            if row.implement_id
            else None
        )
    return data


def listing(db, profile, company_id, model):
    access(db, profile, company_id)
    return {
        "items": [
            view(db, r)
            for r in db.scalars(
                select(model)
                .where(model.company_id == company_id)
                .order_by(model.created_at.desc())
            )
        ]
    }


def save(db, profile, company_id, body, model, identifier=None):
    access(db, profile, company_id)
    row = owned(db, model, company_id, identifier) if identifier else None
    if model is FleetCapability:
        for key, catalog in [
            ("vehicle_type_id", VehicleType),
            ("implement_id", VehicleImplement),
        ]:
            value = getattr(body, key)
            if value is None:
                continue
            item = db.get(catalog, value)
            if not item or (
                not item.is_active and (not row or getattr(row, key) != value)
            ):
                raise HTTPException(422, "Item de catálogo inválido ou inativo.")
        if (
            row is None
            or body.capacity_t != row.capacity_t
            or (body.vehicle_type_id != row.vehicle_type_id)
        ):
            require_plausible_capacity(
                db, body.vehicle_type_id, body.capacity_t, "capacity_t"
            )
    else:
        capability = owned(db, FleetCapability, company_id, body.capability_id)
        if not capability.is_active and (not row or row.capability_id != capability.id):
            raise HTTPException(422, "Capacidade comercial inativa.")
    if row is None:
        row = model(company_id=company_id, created_by=profile.id)
        db.add(row)
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    # Flush via commit handles uniqueness conflicts consistently with other modules.
    from sqlalchemy.exc import IntegrityError

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Registro duplicado ou vínculo inválido.") from None
    log(
        db, profile, "FLEET_UPDATED" if identifier else "FLEET_CREATED", row, company_id
    )
    commit(db)
    return view(db, row)
