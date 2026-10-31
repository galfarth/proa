from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.routes.quotation import DB, Current, Shipper, no_cache
from app.schemas.contract import (
    Cancellation,
    ContractFilters,
    ContractOutput,
    ContractPatch,
    DirectCarrierOption,
    DirectContractInput,
)
from app.schemas.quotation_output import PageOutput
from app.services import contracts as service
from app.services import direct_contracts

router = APIRouter(tags=["contracts"], dependencies=[Depends(no_cache)])


@router.get(
    "/bids/{bid_id}/direct-contract-options", response_model=list[DirectCarrierOption]
)
def direct_options(bid_id: UUID, db: DB, profile: Shipper):
    return direct_contracts.options(db, profile, bid_id)


@router.post("/bids/{bid_id}/direct-contract", response_model=ContractOutput)
def direct_contract(
    bid_id: UUID, payload: DirectContractInput, db: DB, profile: Shipper
):
    return service.view(direct_contracts.create(db, profile, bid_id, payload))


@router.get("/contracts", response_model=PageOutput[ContractOutput])
def contracts(db: DB, profile: Current, filters: Annotated[ContractFilters, Query()]):
    return service.listing(db, profile, filters)


@router.get("/contracts/{contract_id}", response_model=ContractOutput)
def contract(contract_id: UUID, db: DB, profile: Current):
    return service.view(service.owned_contract(db, profile, contract_id))


@router.post("/selections/{selection_id}/contract", response_model=ContractOutput)
def create_contract(selection_id: UUID, db: DB, profile: Shipper):
    return service.view(service.from_selection(db, profile, selection_id))


@router.patch("/contracts/{contract_id}", response_model=ContractOutput)
def patch_contract(contract_id: UUID, payload: ContractPatch, db: DB, profile: Shipper):
    return service.view(service.patch(db, profile, contract_id, payload))


@router.post("/contracts/{contract_id}/activate", response_model=ContractOutput)
def activate(contract_id: UUID, db: DB, profile: Shipper):
    return service.view(service.activate(db, profile, contract_id))


@router.post("/contracts/{contract_id}/cancel", response_model=ContractOutput)
def cancel(contract_id: UUID, payload: Cancellation, db: DB, profile: Shipper):
    return service.view(service.cancel(db, profile, contract_id, payload.reason))
