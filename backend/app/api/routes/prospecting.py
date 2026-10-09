from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.routes.quotation import DB, Shipper, no_cache
from app.schemas.prospecting import InviteCarrier, ProspectFilters
from app.services import prospecting

router = APIRouter(tags=["prospecting"], dependencies=[Depends(no_cache)])


@router.get("/prospecting")
def search(db: DB, profile: Shipper, filters: Annotated[ProspectFilters, Query()]):
    return prospecting.prospect(db, profile, filters)


@router.post("/bids/{bid_id}/invitations")
def invite(bid_id: UUID, body: InviteCarrier, db: DB, profile: Shipper):
    return prospecting.invite(db, profile, bid_id, body.carrier_company_id)
