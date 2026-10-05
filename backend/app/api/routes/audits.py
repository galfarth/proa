from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.routes.quotation import DB, Shipper, no_cache
from app.schemas.audit import AuditFilters, AuditOutput, AuditPage, AuditRun
from app.services import audits

router = APIRouter(tags=["audits"], dependencies=[Depends(no_cache)])


@router.get("/audits", response_model=AuditPage)
def listing(db: DB, profile: Shipper, filters: Annotated[AuditFilters, Query()]):
    return audits.listing(db, profile, filters)


@router.get("/audits/{audit_id}", response_model=AuditOutput)
def detail(audit_id: UUID, db: DB, profile: Shipper):
    return audits.view(db, audits.owned(db, profile, audit_id))


@router.get("/invoices/{invoice_id}/audits", response_model=list[AuditOutput])
def history(invoice_id: UUID, db: DB, profile: Shipper):
    return audits.history(db, profile, invoice_id)


@router.post("/invoices/{invoice_id}/audits", response_model=AuditOutput)
def run(invoice_id: UUID, payload: AuditRun, db: DB, profile: Shipper):
    return audits.view(db, audits.run(db, profile, invoice_id, payload))


@router.post("/audits/{audit_id}/approve", response_model=AuditOutput)
def approve(audit_id: UUID, db: DB, profile: Shipper):
    return audits.view(db, audits.approve(db, profile, audit_id))
