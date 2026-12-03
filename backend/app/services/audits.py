"""Shipper-only, repeatable audit evaluations with preserved evidence."""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError

from app.models.audit import Audit, AuditItem
from app.models.company import Company
from app.models.invoice import Invoice
from app.models.user_profile import UserProfile
from app.services import invoices
from app.services.audit_checks import evaluate
from app.services.audit_evidence import capture
from app.services.audit_explanations import explain
from app.services.financial_pages import audit_page_views
from app.services.quotation import commit
from app.services.sorting import company_name, ordering, rank


def scoped(db, profile):
    if profile.profile_type.value != "SHIPPER":
        raise HTTPException(403, "Auditoria disponível somente ao Embarcador.")
    return select(Audit).where(
        Audit.invoice_id.in_(
            invoices.scoped_query(db, profile).with_only_columns(Invoice.id)
        )
    )


def owned(db, profile, identifier):
    row = db.scalar(scoped(db, profile).where(Audit.id == identifier))
    if row is None:
        raise HTTPException(404, "Auditoria não encontrada.")
    return row


def items(db, identifier):
    return db.scalars(
        select(AuditItem)
        .where(AuditItem.audit_id == identifier)
        .order_by(AuditItem.created_at, AuditItem.id)
    ).all()


def latest(db, invoice_id):
    return db.scalar(
        select(Audit)
        .where(Audit.invoice_id == invoice_id)
        .order_by(Audit.created_at.desc(), Audit.id.desc())
        .limit(1)
    )


def view(db, row, *, rules=None, latest_id=None):
    invoice = db.get(Invoice, row.invoice_id)
    if rules is None:
        rules = items(db, row.id)
    if latest_id is None:
        latest_id = latest(db, invoice.id).id
    return dict(
        id=row.id,
        code=row.code,
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
        carrier_name=db.get(Company, invoice.carrier_company_id).trade_name,
        status=row.status,
        charged_value=str(row.charged_value),
        expected_value=str(row.expected_value)
        if row.expected_value is not None
        else None,
        difference=str(row.difference) if row.difference is not None else None,
        responsible_name=db.get(UserProfile, row.responsible_id).display_name,
        divergence_count=sum(r.blocking for r in rules),
        cte_count=len(row.evidence["documents"]),
        created_at=row.created_at,
        approved_at=row.approved_at,
        is_latest=latest_id == row.id,
        can_approve=latest_id == row.id
        and row.status == "UNDER_REVIEW"
        and invoice.status == "UNDER_AUDIT"
        and not any(r.blocking for r in rules),
        items=[
            dict(
                **explain(row, r),
                id=r.id,
                cte_id=r.cte_id,
                rule=r.rule,
                passed=r.passed,
                blocking=r.blocking,
                description=r.description,
                expected_value=str(r.expected_value)
                if r.expected_value is not None
                else None,
                actual_value=str(r.actual_value)
                if r.actual_value is not None
                else None,
            )
            for r in rules
        ],
    )


def history(db, profile, invoice_id):
    invoices.owned(db, profile, invoice_id)
    return [
        view(db, row)
        for row in db.scalars(
            scoped(db, profile)
            .where(Audit.invoice_id == invoice_id)
            .order_by(Audit.created_at.desc(), Audit.id.desc())
        )
    ]


SORT_COLUMNS = {
    "code": Audit.code,
    "carrier": company_name(Invoice.carrier_company_id),
    "value": Audit.charged_value,
    "difference": Audit.difference,
    "responsible": select(UserProfile.display_name)
    .where(UserProfile.id == Audit.responsible_id)
    .scalar_subquery(),
    "created": Audit.created_at,
    "status": rank(Audit.status, ["PENDING", "UNDER_REVIEW", "DIVERGENT", "APPROVED"]),
}


def latest_ids():
    """The last audit of each invoice."""
    ranked = select(
        Audit.id.label("id"),
        func.row_number()
        .over(
            partition_by=Audit.invoice_id,
            order_by=[Audit.created_at.desc(), Audit.id.desc()],
        )
        .label("position"),
    ).subquery()
    return select(ranked.c.id).where(ranked.c.position == 1)


def listing(db, profile, filters):
    query = (
        scoped(db, profile)
        .join(Invoice, Invoice.id == Audit.invoice_id)
        .where(Audit.id.in_(latest_ids()))
    )
    for key in ["company_id", "branch_id", "carrier_company_id"]:
        if value := getattr(filters, key):
            query = query.where(getattr(Invoice, key) == value)
    for key in ["responsible_id", "status"]:
        if value := getattr(filters, key):
            query = query.where(getattr(Audit, key) == value)
    if filters.date_from:
        query = query.where(
            Audit.created_at
            >= datetime.combine(filters.date_from, datetime.min.time(), UTC)
        )
    if filters.date_to:
        query = query.where(
            Audit.created_at
            < datetime.combine(
                filters.date_to + timedelta(days=1), datetime.min.time(), UTC
            )
        )
    if filters.classification:
        query = query.where(
            Audit.id.in_(
                select(AuditItem.audit_id).where(
                    AuditItem.rule == filters.classification,
                    AuditItem.blocking.is_(True),
                )
            )
        )
    for limit, lower in [(filters.impact_min, True), (filters.impact_max, False)]:
        if limit is not None:
            query = query.where(
                func.abs(Audit.difference) >= limit
                if lower
                else func.abs(Audit.difference) <= limit
            )
    subset = query.subquery()
    month_start = datetime.now(UTC).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    summary = (
        db.execute(
            select(
                func.count().label("total"),
                func.count()
                .filter(subset.c.status == "UNDER_REVIEW")
                .label("under_review"),
                func.count().filter(subset.c.status == "DIVERGENT").label("divergent"),
                func.count()
                .filter(subset.c.approved_at >= month_start)
                .label("approved_month"),
                func.count()
                .filter(subset.c.difference.is_(None))
                .label("unknown_impact"),
                func.coalesce(
                    func.sum(
                        case((subset.c.difference > 0, subset.c.difference), else_=0)
                    ),
                    0,
                ).label("financial_impact"),
            )
        )
        .mappings()
        .one()
    )
    total = summary["total"]
    rows = db.scalars(
        query.order_by(
            *ordering(
                filters.sort, SORT_COLUMNS, Audit.created_at.desc(), Audit.id.desc()
            )
        )
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()
    return dict(
        items=audit_page_views(db, rows),
        total=total,
        page=filters.page,
        page_size=filters.page_size,
        counts={},
        summary={**dict(summary), "financial_impact": str(summary["financial_impact"])},
    )


def run(db, profile, invoice_id, payload):
    scoped(db, profile)
    invoice = invoices.owned(db, profile, invoice_id, lock=True)
    previous = db.scalar(select(Audit).where(Audit.request_id == payload.request_id))
    if previous:
        if previous.invoice_id != invoice.id:
            raise HTTPException(409, "Solicitação já utilizada em outra fatura.")
        return owned(db, profile, previous.id)
    if invoice.status not in {"SUBMITTED", "UNDER_AUDIT", "DIVERGENT"}:
        raise HTTPException(409, "Esta fatura não permite nova auditoria.")
    documents = invoices.documents(db, invoice)
    checks, expected = evaluate(db, invoice, documents)
    divergent = any(c["blocking"] for c in checks)
    evidence = capture(db, invoice, documents)
    # Explicit UTC microseconds preserve evaluation order even in one DB transaction.
    row = Audit(
        invoice_id=invoice.id,
        request_id=payload.request_id,
        status="DIVERGENT" if divergent else "UNDER_REVIEW",
        charged_value=invoice.total_value,
        expected_value=expected,
        difference=invoice.total_value - expected if expected is not None else None,
        responsible_id=profile.id,
        evidence=evidence,
        created_at=datetime.now(UTC),
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "Solicitação já utilizada. Recarregue a fatura."
        ) from None
    db.add_all([AuditItem(audit_id=row.id, **check) for check in checks])
    invoice.status = "DIVERGENT" if divergent else "UNDER_AUDIT"
    for document in documents:
        blocked = any(
            c["blocking"] and c["cte_id"] in {None, document.id} for c in checks
        )
        document.validation_status = "DIVERGENT" if blocked else "VALID"
        document.has_divergence = blocked
    commit(db)
    db.refresh(row)
    return row


def approve(db, profile, identifier):
    row = owned(db, profile, identifier)
    invoice = invoices.owned(db, profile, row.invoice_id, lock=True)
    db.refresh(row)
    if row.status == "APPROVED" and invoice.status == "APPROVED_FOR_PAYMENT":
        return row
    if latest(db, invoice.id).id != row.id:
        raise HTTPException(409, "Aprove somente a análise mais recente.")
    if (
        row.status != "UNDER_REVIEW"
        or invoice.status != "UNDER_AUDIT"
        or any(r.blocking for r in items(db, row.id))
    ):
        raise HTTPException(
            409, "Existem divergências impeditivas ou estado incompatível."
        )
    documents = invoices.documents(db, invoice)
    checks, expected = evaluate(db, invoice, documents)
    if (
        any(c["blocking"] for c in checks)
        or expected != row.expected_value
        or invoice.total_value != row.charged_value
        or capture(db, invoice, documents) != row.evidence
    ):
        raise HTTPException(409, "As evidências mudaram. Execute nova auditoria.")
    row.status, row.approved_by, row.approved_at = (
        "APPROVED",
        profile.id,
        datetime.now(UTC),
    )
    invoice.status = "APPROVED_FOR_PAYMENT"
    commit(db)
    return row
