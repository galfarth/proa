"""Current operational aggregates, always scoped by membership and active context."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.api.routes.quotation import DB, Current, no_cache
from app.services.dashboard import operational_summary

router = APIRouter(tags=["dashboard"], dependencies=[Depends(no_cache)])


@router.get("/dashboard/summary")
def summary(db: DB, profile: Current, company_id: UUID, branch_id: UUID):
    if profile.profile_type.value not in {"SHIPPER", "CARRIER"}:
        raise HTTPException(403, "Perfil sem painel operacional.")
    return operational_summary(db, profile, company_id, branch_id)
