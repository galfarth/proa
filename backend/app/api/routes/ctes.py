from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.routes.quotation import DB, Current, Shipper, no_cache
from app.schemas.cte import CteDetailOutput, CteFilters, CteInput, CteOutput
from app.schemas.quotation_output import PageOutput
from app.services import ctes as service

router = APIRouter(tags=["ctes"], dependencies=[Depends(no_cache)])


@router.get("/ctes", response_model=PageOutput[CteOutput])
def ctes(db: DB, profile: Current, filters: Annotated[CteFilters, Query()]):
    return service.listing(db, profile, filters)


@router.get("/ctes/{cte_id}", response_model=CteDetailOutput)
def detail(cte_id: UUID, db: DB, profile: Current):
    return service.detail_view(db, service.owned(db, profile, cte_id))


@router.post("/ctes", response_model=CteOutput)
def create(payload: CteInput, db: DB, profile: Shipper):
    raise HTTPException(
        403, "CT-e deve ser importado pela Transportadora em Documentos."
    )
