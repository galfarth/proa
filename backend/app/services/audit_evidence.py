"""Immutable source snapshot used to reject decisions over changed evidence."""

from fastapi.encoders import jsonable_encoder

from app.models.bid_selection import BidSelection
from app.models.company import Company
from app.models.contract import Contract


def capture(db, invoice, documents):
    contracts = [db.get(Contract, d.contract_id) for d in documents]
    selections = [
        db.get(BidSelection, c.bid_selection_id)
        for c in contracts
        if c and c.bid_selection_id
    ]
    return jsonable_encoder(
        dict(
            version=2,
            invoice_number=invoice.invoice_number,
            total=str(invoice.total_value),
            due_date=invoice.due_date,
            documents=[
                dict(
                    id=d.id,
                    number=d.number,
                    contract_id=d.contract_id,
                    freight_value=str(d.freight_value),
                    volume=str(d.volume),
                    issue_date=d.issue_date,
                    status=d.status,
                    access_key=d.access_key,
                    imported_data=d.imported_data,
                )
                for d in documents
            ],
            contracts=[
                dict(
                    id=c.id,
                    number=c.contract_number,
                    status=c.status,
                    carrier_name=db.get(Company, c.carrier_company_id).trade_name,
                    carrier_tax_id=db.get(Company, c.carrier_company_id).tax_id,
                    bid_selection_id=c.bid_selection_id,
                    pricing_basis=c.pricing_basis,
                    valid_from=c.valid_from,
                    valid_until=c.valid_until,
                    freight_value=str(c.freight_value),
                    price_per_ton=str(c.price_per_ton)
                    if c.price_per_ton is not None
                    else None,
                    contracted_volume=str(c.contracted_volume),
                    snapshot=c.commercial_snapshot,
                )
                for c in contracts
                if c
            ],
            selections=[
                dict(id=s.id, snapshot=s.decision_snapshot, reversed_at=s.reversed_at)
                for s in selections
                if s
            ],
        )
    )
