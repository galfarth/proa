"""Load references for an already authorized page without per-row SQL calls."""

from collections import defaultdict

from sqlalchemy import func, select

from app.models.audit import Audit, AuditItem
from app.models.company import Company
from app.models.contract import Contract
from app.models.cte import Cte
from app.models.invoice import Invoice, InvoiceCte
from app.models.issue import IssueEvent
from app.models.user_profile import UserProfile


def _load(db, model, identifiers):
    # Keep these objects alive until serialization: SQLAlchemy's identity map
    # holds weak references, so dropping them would restore per-row .get() calls.
    ids = {identifier for identifier in identifiers if identifier is not None}
    return list(db.scalars(select(model).where(model.id.in_(ids)))) if ids else []


def cte_page_views(db, rows):
    from app.services.ctes import view

    related = _load(db, Contract, (row.contract_id for row in rows))
    result = [view(db, row) for row in rows]
    related.clear()
    return result


def invoice_page_views(db, rows):
    from app.services.invoices import view

    if not rows:
        return []
    documents = defaultdict(list)
    active_ids = {row.id for row in rows if row.status != "CANCELLED"}
    if active_ids:
        for invoice_id, document in db.execute(
            select(InvoiceCte.invoice_id, Cte)
            .join(Cte, Cte.id == InvoiceCte.cte_id)
            .where(InvoiceCte.invoice_id.in_(active_ids))
            .order_by(Cte.id)
        ):
            documents[invoice_id].append(document)
    related = _load(
        db,
        Company,
        (
            identifier
            for row in rows
            for identifier in (
                row.company_id,
                row.carrier_company_id,
            )
        ),
    )
    related.extend(
        _load(
            db,
            Contract,
            (doc.contract_id for docs in documents.values() for doc in docs),
        )
    )
    result = [view(db, row, document_rows=documents[row.id]) for row in rows]
    related.clear()
    return result


def audit_page_views(db, rows):
    from app.services.audits import view

    if not rows:
        return []
    invoices = _load(db, Invoice, (row.invoice_id for row in rows))
    rules = defaultdict(list)
    for rule in db.scalars(
        select(AuditItem)
        .where(AuditItem.audit_id.in_({row.id for row in rows}))
        .order_by(AuditItem.created_at, AuditItem.id)
    ):
        rules[rule.audit_id].append(rule)
    latest = (
        select(
            Audit.id,
            Audit.invoice_id,
            func.row_number()
            .over(
                partition_by=Audit.invoice_id,
                order_by=[Audit.created_at.desc(), Audit.id.desc()],
            )
            .label("position"),
        )
        .where(Audit.invoice_id.in_({row.invoice_id for row in rows}))
        .subquery()
    )
    latest_ids = dict(
        db.execute(
            select(latest.c.invoice_id, latest.c.id).where(latest.c.position == 1)
        ).all()
    )
    related = _load(db, Company, (invoice.carrier_company_id for invoice in invoices))
    related.extend(_load(db, UserProfile, (row.responsible_id for row in rows)))
    result = [
        view(db, row, rules=rules[row.id], latest_id=latest_ids[row.invoice_id])
        for row in rows
    ]
    related.clear()
    return result


def issue_page_views(db, rows, profile):
    from app.services.issues import view

    if not rows:
        return []
    items = _load(db, AuditItem, (row.audit_item_id for row in rows))
    audits = _load(db, Audit, (item.audit_id for item in items))
    related = _load(db, Invoice, (audit.invoice_id for audit in audits))
    events = defaultdict(list)
    for entry in db.scalars(
        select(IssueEvent)
        .where(IssueEvent.issue_id.in_({row.id for row in rows}))
        .order_by(IssueEvent.created_at, IssueEvent.id)
    ):
        events[entry.issue_id].append(entry)
    actor_ids = {row.responsible_id for row in rows} | {
        entry.actor_id for group in events.values() for entry in group
    }
    related.extend(_load(db, UserProfile, actor_ids))
    result = [view(db, row, profile, events=events[row.id]) for row in rows]
    related.clear()
    return result
