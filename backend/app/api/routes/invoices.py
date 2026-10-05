from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.routes.quotation import DB, Carrier, Current, no_cache
from app.schemas.invoice import (
    InvoiceFilters,
    InvoiceInput,
    InvoiceOutput,
    InvoiceTransition,
)
from app.schemas.quotation_output import PageOutput
from app.services import invoices as service

router = APIRouter(tags=["invoices"], dependencies=[Depends(no_cache)])


@router.get("/invoices", response_model=PageOutput[InvoiceOutput])
def listing(db: DB, profile: Current, filters: Annotated[InvoiceFilters, Query()]):
    return service.listing(db, profile, filters)


@router.get("/invoices/{invoice_id}", response_model=InvoiceOutput)
def detail(invoice_id: UUID, db: DB, profile: Current):
    return service.view(db, service.owned(db, profile, invoice_id))


@router.post("/invoices", response_model=InvoiceOutput)
def create(payload: InvoiceInput, db: DB, profile: Carrier):
    return service.view(db, service.create(db, profile, payload))


@router.post("/invoices/{invoice_id}/status", response_model=InvoiceOutput)
def status(invoice_id: UUID, payload: InvoiceTransition, db: DB, profile: Carrier):
    return service.view(db, service.transition(db, profile, invoice_id, payload.status))


@router.patch("/invoices/{invoice_id}", response_model=InvoiceOutput)
def update(invoice_id: UUID, payload: InvoiceInput, db: DB, profile: Carrier):
    return service.view(db, service.update(db, profile, invoice_id, payload))
