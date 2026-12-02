from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.routes.quotation import DB, Carrier, Current, Shipper, no_cache
from app.schemas.invoice import (
    InvoiceCorrectionInput,
    InvoiceFilters,
    InvoiceInput,
    InvoiceOutput,
    InvoiceTransition,
)
from app.schemas.quotation_output import PageOutput
from app.services import invoices as service
from app.services.invoice_audit_summary import latest_audit_summary

router = APIRouter(tags=["invoices"], dependencies=[Depends(no_cache)])


@router.get("/invoices", response_model=PageOutput[InvoiceOutput])
def listing(db: DB, profile: Current, filters: Annotated[InvoiceFilters, Query()]):
    return service.listing(db, profile, filters)


@router.get("/invoices/{invoice_id}", response_model=InvoiceOutput)
def detail(invoice_id: UUID, db: DB, profile: Current):
    row = service.owned(db, profile, invoice_id)
    return service.view(db, row) | {"audit": latest_audit_summary(db, row)}


@router.post("/invoices", response_model=InvoiceOutput)
def create(payload: InvoiceInput, db: DB, profile: Carrier):
    return service.view(db, service.create(db, profile, payload))


@router.post("/invoices/{invoice_id}/status", response_model=InvoiceOutput)
def status(invoice_id: UUID, payload: InvoiceTransition, db: DB, profile: Carrier):
    return service.view(db, service.transition(db, profile, invoice_id, payload.status))


@router.patch("/invoices/{invoice_id}", response_model=InvoiceOutput)
def update(invoice_id: UUID, payload: InvoiceInput, db: DB, profile: Carrier):
    return service.view(db, service.update(db, profile, invoice_id, payload))


@router.get("/invoices/{invoice_id}/corrections")
def correction_history(invoice_id: UUID, db: DB, profile: Current):
    from app.services.invoice_corrections import history

    return history(db, profile, invoice_id)


@router.post(
    "/invoices/{invoice_id}/return-for-correction", response_model=InvoiceOutput
)
def return_for_correction(
    invoice_id: UUID, payload: InvoiceCorrectionInput, db: DB, profile: Shipper
):
    from app.services.invoice_corrections import return_for_correction as perform

    return service.view(db, perform(db, profile, invoice_id, payload.reason))
