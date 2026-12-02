"""What the latest audit of an invoice found, grouped so a person can act on it."""

from decimal import Decimal

from sqlalchemy import select

from app.models.audit import Audit, AuditItem
from app.models.cte import Cte
from app.services.audit_explanations import RULES


def latest_audit_summary(db, invoice):
    audit = db.scalar(
        select(Audit)
        .where(Audit.invoice_id == invoice.id)
        .order_by(Audit.created_at.desc(), Audit.id.desc())
        .limit(1)
    )
    if audit is None:
        return None
    failed = db.execute(
        select(AuditItem, Cte.number)
        .outerjoin(Cte, Cte.id == AuditItem.cte_id)
        .where(AuditItem.audit_id == audit.id, AuditItem.passed.is_(False))
        .order_by(AuditItem.created_at, AuditItem.id)
    ).all()
    findings = {}
    for item, number in failed:
        _, title, responsible, guidance = RULES.get(
            item.rule, (None, item.description, None, "")
        )
        finding = findings.setdefault(
            item.rule,
            dict(
                rule=item.rule,
                title=title,
                responsible=responsible,
                guidance=guidance,
                documents=[],
                amount=None,
            ),
        )
        if number and number not in finding["documents"]:
            finding["documents"].append(number)
        if item.expected_value is not None and item.actual_value is not None:
            difference = item.actual_value - item.expected_value
            finding["amount"] = str(Decimal(finding["amount"] or 0) + difference)
    return dict(
        id=audit.id,
        code=audit.code,
        status=audit.status,
        created_at=audit.created_at,
        expected_value=None
        if audit.expected_value is None
        else str(audit.expected_value),
        difference=None if audit.difference is None else str(audit.difference),
        findings=list(findings.values()),
    )
