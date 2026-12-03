from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import case, func, select

from app.models.audit import Audit, AuditItem
from app.models.invoice import Invoice
from app.models.issue import Issue, IssueEvent
from app.models.user_profile import UserProfile
from app.services import audits, invoices
from app.services.audit_explanations import RULES, explain
from app.services.financial_pages import issue_page_views
from app.services.quotation import commit
from app.services.sorting import ordering, rank


def scoped(db, profile):
    query = (
        select(Issue)
        .join(AuditItem, AuditItem.id == Issue.audit_item_id)
        .join(Audit, Audit.id == AuditItem.audit_id)
        .where(
            Audit.invoice_id.in_(
                invoices.scoped_query(db, profile).with_only_columns(Invoice.id)
            )
        )
    )
    if profile.profile_type.value == "CARRIER":
        query = query.where(Issue.responsible_party == "CARRIER")
    return query


def owned(db, profile, identifier, lock=False):
    query = scoped(db, profile).where(Issue.id == identifier)
    row = db.scalar(query.with_for_update(of=Issue) if lock else query)
    if not row:
        raise HTTPException(404, "Pendência não encontrada.")
    return row


def view(db, row, profile, *, events=None):
    item = db.get(AuditItem, row.audit_item_id)
    audit = db.get(Audit, item.audit_id)
    invoice = db.get(Invoice, audit.invoice_id)
    info = explain(audit, item)
    if events is None:
        events = db.scalars(
            select(IssueEvent)
            .where(IssueEvent.issue_id == row.id)
            .order_by(IssueEvent.created_at, IssueEvent.id)
        ).all()
    # The DTO is an allowlist: never expose selection snapshots or other carriers.
    return dict(
        id=row.id,
        code=row.code,
        audit_id=audit.id,
        audit_item_id=item.id,
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
        cte_id=item.cte_id,
        source_type="AUDIT",
        source_id=audit.id,
        category=info["classification"],
        title=info["title"],
        description=item.description,
        context=info,
        status=row.status,
        severity=row.severity,
        responsible_party=row.responsible_party,
        responsible_name=db.get(UserProfile, row.responsible_id).display_name
        if row.responsible_id
        else None,
        due_date=row.due_date,
        created_at=row.created_at,
        resolved_at=row.resolved_at,
        resolution=row.resolution,
        can_manage=profile.profile_type.value == row.responsible_party,
        events=[
            dict(
                id=e.id,
                action=e.action,
                message=e.message,
                created_at=e.created_at,
                actor=db.get(UserProfile, e.actor_id).display_name,
            )
            for e in events
        ],
    )


SORT_COLUMNS = {
    "code": Issue.code,
    "category": rank(AuditItem.rule, sorted(RULES, key=lambda rule: RULES[rule][1])),
    "responsible": func.coalesce(
        select(UserProfile.display_name)
        .where(UserProfile.id == Issue.responsible_id)
        .scalar_subquery(),
        case(
            (Issue.responsible_party == "CARRIER", "Transportadora"), else_="Embarcador"
        ),
    ),
    "due": Issue.due_date,
    "severity": rank(Issue.severity, ["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
    "status": rank(Issue.status, ["OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED"]),
}


def listing(db, profile, filters):
    query = scoped(db, profile).join(Invoice, Invoice.id == Audit.invoice_id)
    for key in ["status", "severity", "responsible_party"]:
        if value := getattr(filters, key):
            query = query.where(getattr(Issue, key) == value)
    if filters.company_id:
        column = (
            Invoice.carrier_company_id
            if profile.profile_type.value == "CARRIER"
            else Invoice.company_id
        )
        query = query.where(column == filters.company_id)
    if filters.branch_id:
        column = (
            Invoice.carrier_branch_id
            if profile.profile_type.value == "CARRIER"
            else Invoice.branch_id
        )
        query = query.where(column == filters.branch_id)
    if filters.category:
        query = query.where(
            AuditItem.rule.in_(
                [r for r, v in RULES.items() if v[0] == filters.category]
            )
        )
    if filters.due_before:
        query = query.where(Issue.due_date <= filters.due_before)
    if filters.date_from:
        query = query.where(
            Issue.created_at
            >= datetime.combine(filters.date_from, datetime.min.time(), UTC)
        )
    if filters.date_to:
        query = query.where(
            Issue.created_at
            < datetime.combine(
                filters.date_to + timedelta(days=1), datetime.min.time(), UTC
            )
        )
    subset = query.subquery()
    open_statuses = subset.c.status.in_(["OPEN", "IN_PROGRESS"])
    summary = (
        db.execute(
            select(
                func.count().label("total"),
                func.count()
                .filter(open_statuses, subset.c.severity == "CRITICAL")
                .label("critical"),
                func.count()
                .filter(open_statuses, subset.c.due_date == datetime.now(UTC).date())
                .label("due_today"),
                func.count()
                .filter(subset.c.status == "IN_PROGRESS")
                .label("in_progress"),
            )
        )
        .mappings()
        .one()
    )
    total = summary["total"]
    rows = db.scalars(
        query.order_by(
            *ordering(filters.sort, SORT_COLUMNS, Issue.created_at.desc(), Issue.id)
        )
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    ).all()
    return dict(
        items=issue_page_views(db, rows, profile),
        total=total,
        page=filters.page,
        page_size=filters.page_size,
        summary=dict(summary),
    )


def create(db, profile, payload):
    if profile.profile_type.value != "SHIPPER":
        raise HTTPException(403, "Somente o Embarcador abre pendências de auditoria.")
    item = db.get(AuditItem, payload.audit_item_id)
    if not item:
        raise HTTPException(404, "Divergência não encontrada.")
    audit = audits.owned(db, profile, item.audit_id)
    invoices.owned(db, profile, audit.invoice_id, lock=True)
    previous = db.scalar(select(Issue).where(Issue.audit_item_id == item.id))
    if previous:
        return previous
    if not item.blocking or audits.latest(db, audit.invoice_id).id != audit.id:
        raise HTTPException(409, "Selecione uma divergência da análise mais recente.")
    row = Issue(**payload.model_dump(), created_by=profile.id)
    db.add(row)
    db.flush()
    db.add(
        IssueEvent(
            issue_id=row.id,
            actor_id=profile.id,
            created_at=datetime.now(UTC),
            action="CREATE",
            message="Pendência aberta a partir da divergência da auditoria.",
        )
    )
    commit(db)
    return row


def act(db, profile, identifier, payload):
    row = owned(db, profile, identifier, lock=True)
    if row.status in {"RESOLVED", "CANCELLED"}:
        raise HTTPException(
            409, "Pendência encerrada; consulte o histórico e reexecute a auditoria."
        )
    if payload.action == "CANCEL" and profile.profile_type.value != "SHIPPER":
        raise HTTPException(403, "Somente o Embarcador cancela pendências.")
    if (
        payload.action in {"ASSUME", "RESOLVE"}
        and profile.profile_type.value != row.responsible_party
    ):
        raise HTTPException(403, "Ação reservada ao perfil responsável.")
    message = payload.message.strip()
    if payload.action != "ASSUME" and not message:
        raise HTTPException(
            422, "Descreva a resposta, resolução ou motivo do cancelamento."
        )
    if payload.action == "ASSUME":
        if row.responsible_id and row.responsible_id != profile.id:
            raise HTTPException(409, "Outro usuário já assumiu esta pendência.")
        row.responsible_id, row.status = profile.id, "IN_PROGRESS"
    elif payload.action in {"RESOLVE", "CANCEL"}:
        row.status = "RESOLVED" if payload.action == "RESOLVE" else "CANCELLED"
        row.resolution, row.resolved_at = message, datetime.now(UTC)
    db.add(
        IssueEvent(
            issue_id=row.id,
            actor_id=profile.id,
            created_at=datetime.now(UTC),
            action=payload.action,
            message=message or "Responsável assumiu a pendência.",
        )
    )
    # Closing an issue never alters source documents, audit results or invoice status.
    commit(db)
    return row
