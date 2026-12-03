"""Notification feed of the active company and branch."""

from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AfterValidator, BaseModel

from app.api.routes.quotation import DB, Current, no_cache
from app.services.notifications import recent

router = APIRouter(tags=["notifications"], dependencies=[Depends(no_cache)])


class Notification(BaseModel):
    kind: str
    target_id: UUID
    code: str
    party: str | None
    amount: Decimal | None
    detail: str | None
    created_at: Annotated[
        datetime,
        AfterValidator(lambda v: v if v.tzinfo else v.replace(tzinfo=UTC)),
    ]


@router.get("/notifications", response_model=list[Notification])
def notifications(db: DB, profile: Current, company_id: UUID, branch_id: UUID):
    if profile.profile_type.value not in {"SHIPPER", "CARRIER"}:
        raise HTTPException(403, "Perfil sem notificações operacionais.")
    return recent(db, profile, company_id, branch_id)
