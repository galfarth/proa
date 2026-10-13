from fastapi import HTTPException
from sqlalchemy import select

from app.models.invoice_correction import InvoiceCorrection
from app.services import invoices
from app.services.quotation import commit


def history(db, profile, identifier):
    invoices.owned(db, profile, identifier)
    return [
        dict(
            id=row.id,
            reason=row.reason,
            returned_by=row.returned_by,
            created_at=row.created_at,
            snapshot=row.snapshot,
            resubmitted_at=row.resubmitted_at,
            resubmitted_by=row.resubmitted_by,
        )
        for row in db.scalars(
            select(InvoiceCorrection)
            .where(InvoiceCorrection.invoice_id == identifier)
            .order_by(InvoiceCorrection.created_at)
        )
    ]


def return_for_correction(db, profile, identifier, reason):
    if profile.profile_type.value != "SHIPPER":
        raise HTTPException(403, "Somente o Embarcador devolve a cobrança.")
    row = invoices.owned(db, profile, identifier, lock=True)
    if row.status != "DIVERGENT":
        raise HTTPException(409, "Somente fatura divergente pode ser devolvida.")
    # Previous audits retain their own immutable evidence.
    from app.schemas.invoice import InvoiceOutput

    snapshot = InvoiceOutput.model_validate(invoices.view(db, row)).model_dump(
        mode="json"
    )
    db.add(
        InvoiceCorrection(
            invoice_id=row.id, returned_by=profile.id, reason=reason, snapshot=snapshot
        )
    )
    row.status = "DRAFT"
    # Keep submitted_at so the shipper retains access throughout correction.
    commit(db)
    return row
