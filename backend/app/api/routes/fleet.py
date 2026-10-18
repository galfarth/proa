from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.api.routes.quotation import DB, Current, no_cache
from app.models.fleet import FleetCapability, FleetVehicle, VehicleImplement
from app.schemas.fleet import CapabilityInput, VehicleInput
from app.services import fleet as service
from app.services.quotation_views import fields

router = APIRouter(tags=["fleet"], dependencies=[Depends(no_cache)])


@router.get("/companies/{company_id}/fleet/implements")
def implements(company_id: UUID, db: DB, profile: Current):
    service.access(db, profile, company_id)
    return {
        "items": [
            fields(r, "id code name is_active")
            for r in db.scalars(
                select(VehicleImplement).order_by(VehicleImplement.name)
            )
        ]
    }


@router.get("/companies/{company_id}/fleet/capabilities")
def capabilities(company_id: UUID, db: DB, profile: Current):
    return service.listing(db, profile, company_id, FleetCapability)


@router.post("/companies/{company_id}/fleet/capabilities", status_code=201)
def create_capability(
    company_id: UUID, body: CapabilityInput, db: DB, profile: Current
):
    return service.save(db, profile, company_id, body, FleetCapability)


@router.put("/companies/{company_id}/fleet/capabilities/{identifier}")
def update_capability(
    company_id: UUID, identifier: UUID, body: CapabilityInput, db: DB, profile: Current
):
    return service.save(db, profile, company_id, body, FleetCapability, identifier)


@router.get("/companies/{company_id}/fleet/vehicles")
def vehicles(company_id: UUID, db: DB, profile: Current):
    return service.listing(db, profile, company_id, FleetVehicle)


@router.post("/companies/{company_id}/fleet/vehicles", status_code=201)
def create_vehicle(company_id: UUID, body: VehicleInput, db: DB, profile: Current):
    return service.save(db, profile, company_id, body, FleetVehicle)


@router.put("/companies/{company_id}/fleet/vehicles/{identifier}")
def update_vehicle(
    company_id: UUID, identifier: UUID, body: VehicleInput, db: DB, profile: Current
):
    return service.save(db, profile, company_id, body, FleetVehicle, identifier)


@router.get("/vehicle-implements")
def implement_catalog(db: DB, profile: Current):
    return {
        "items": [
            fields(r, "id code name is_active")
            for r in db.scalars(
                select(VehicleImplement)
                .where(VehicleImplement.is_active.is_(True))
                .order_by(VehicleImplement.name)
            )
        ]
    }
