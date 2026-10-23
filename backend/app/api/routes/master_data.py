"""Explicit resources sharing catalog infrastructure, not domain rules."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_profile
from app.db.session import get_db_session
from app.models.master_data import Packaging, ProductPackaging
from app.models.user_profile import UserProfile
from app.schemas import master_data as schemas
from app.services import master_data as service

router = APIRouter(tags=["master-data"])
DB = Annotated[Session, Depends(get_db_session)]
Current = Annotated[UserProfile, Depends(get_current_profile)]
Filters = Annotated[schemas.CatalogFilters, Query()]


def register(resource, input_schema, output_schema):
    def listing(db: DB, profile: Current, filters: Filters, response: Response):
        response.headers["Cache-Control"] = "no-store"
        return service.list_records(db, profile, resource, filters)

    def detail(record_id: UUID, db: DB, profile: Current, filters: Filters):
        return service.get_record(db, profile, resource, record_id, filters)

    def create(payload, db: DB, profile: Current):
        return service.save_record(db, profile, resource, payload.model_dump())

    create.__annotations__["payload"] = input_schema

    def update(record_id: UUID, payload: dict, db: DB, profile: Current):
        row = service.get_record(
            db, profile, resource, record_id, schemas.CatalogFilters()
        )
        current = {field: getattr(row, field) for field in input_schema.model_fields}
        try:
            validated: BaseModel = input_schema.model_validate(current | payload)
        except ValidationError as exc:
            raise RequestValidationError(exc.errors()) from exc
        values = validated.model_dump(include=set(payload))
        return service.save_record(db, profile, resource, values, row)

    router.add_api_route(
        f"/{resource}",
        listing,
        methods=["GET"],
        response_model=schemas.CatalogPage[output_schema],
        name=f"list_{resource}",
    )
    router.add_api_route(
        f"/{resource}/{{record_id}}",
        detail,
        methods=["GET"],
        response_model=output_schema,
        name=f"get_{resource}",
    )
    router.add_api_route(
        f"/{resource}",
        create,
        methods=["POST"],
        response_model=output_schema,
        status_code=201,
        name=f"create_{resource}",
    )
    router.add_api_route(
        f"/{resource}/{{record_id}}",
        update,
        methods=["PATCH"],
        response_model=output_schema,
        name=f"update_{resource}",
    )


for resource, name in [
    ("locations", "Location"),
    ("products", "Product"),
    ("packagings", "Packaging"),
    ("units", "Unit"),
    ("vehicle-types", "VehicleType"),
    ("vehicle-implements", "VehicleImplement"),
    ("routes", "Route"),
]:
    register(
        resource, getattr(schemas, name + "Input"), getattr(schemas, name + "Output")
    )


@router.get(
    "/products/{record_id}/packagings", response_model=list[schemas.PackagingOutput]
)
def compatible_packagings(record_id: UUID, db: DB, profile: Current, filters: Filters):
    product = service.get_record(db, profile, "products", record_id, filters)
    return db.scalars(
        select(Packaging)
        .join(ProductPackaging, ProductPackaging.packaging_id == Packaging.id)
        .where(
            ProductPackaging.product_id == product.id,
            Packaging.is_active.is_(True),
        )
        .order_by(Packaging.name, Packaging.id)
    ).all()
