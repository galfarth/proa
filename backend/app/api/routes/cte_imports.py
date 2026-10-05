from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.routes.quotation import DB, Carrier, no_cache
from app.importing.cte_email import synchronize
from app.models.cte_import import CteImport
from app.schemas.cte_import import (
    AssociationInput,
    EmailSyncInput,
    ImportBatch,
    ImportOutput,
)
from app.services.cte_imports import CteImportService, query, view

router = APIRouter(tags=["cte-imports"], dependencies=[Depends(no_cache)])


@router.get("/cte-imports", response_model=list[ImportOutput])
def listing(db: DB, profile: Carrier):
    return [
        view(r)
        for r in db.scalars(
            query(db, profile).order_by(CteImport.created_at.desc()).limit(100)
        ).all()
    ]


@router.post("/cte-imports", response_model=list[ImportOutput])
def upload(payload: ImportBatch, db: DB, profile: Carrier):
    service = CteImportService(db, profile)
    return [
        view(service.ingest(payload.company_id, payload.branch_id, f.filename, f.xml))
        for f in payload.files
    ]


@router.post("/cte-imports/{identifier}/associate", response_model=ImportOutput)
def associate(identifier: UUID, payload: AssociationInput, db: DB, profile: Carrier):
    return view(
        CteImportService(db, profile).associate(identifier, payload.contract_id)
    )


@router.post("/cte-imports/sync-email", response_model=list[ImportOutput])
def sync_email(payload: EmailSyncInput, db: DB, profile: Carrier):
    return [
        view(row)
        for row in synchronize(db, profile, payload.company_id, payload.branch_id)
    ]
