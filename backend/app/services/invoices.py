from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError

from app.models.company import Company
from app.models.contract import Contract
from app.models.cte import Cte
from app.models.invoice import Invoice, InvoiceCte, InvoiceSequence
from app.models.invoice_correction import InvoiceCorrection
from app.repositories.quotation import memberships, tenant_condition
from app.schemas.cte import CteOutput
from app.services import ctes
from app.services.audit_checks import expected_freight
from app.services.financial_pages import invoice_page_views
from app.services.quotation import commit
from app.services.quotation_views import fields
from app.services.sorting import company_name, ordering, rank, sorted_rows


def scoped_query(db, profile):
    members = memberships(db, profile)
    if profile.profile_type.value == "SHIPPER":
        return select(Invoice).where(
            tenant_condition(members, Invoice.company_id, Invoice.branch_id),
            Invoice.submitted_at.is_not(None),
        )
    if profile.profile_type.value == "CARRIER":
        return select(Invoice).where(
            tenant_condition(
                members, Invoice.carrier_company_id, Invoice.carrier_branch_id
            )
        )
    raise HTTPException(403, "Perfil sem acesso a faturas.")


def require_carrier(profile):
    if profile.profile_type.value != "CARRIER":
        raise HTTPException(403, "Somente a Transportadora cria ou envia cobranças.")


def owned(db, profile, identifier, lock=False):
    query = scoped_query(db, profile).where(Invoice.id == identifier)
    row = db.scalar(query.with_for_update() if lock else query)
    if row is None:
        raise HTTPException(404, "Fatura não encontrada.")
    return row


def documents(db, row):
    return db.scalars(
        select(Cte)
        .join(InvoiceCte, InvoiceCte.cte_id == Cte.id)
        .where(InvoiceCte.invoice_id == row.id)
        .order_by(Cte.id)
    ).all()


def view(db, row, *, document_rows=None):
    result = fields(
        row,
        "id company_id branch_id carrier_company_id invoice_number "
        "issue_date due_date total_value status created_at updated_at "
        "carrier_branch_id notes submitted_at",
    )
    active = row.status != "CANCELLED"
    rows = (
        (document_rows if document_rows is not None else documents(db, row))
        if active
        else []
    )
    docs = [ctes.view(db, r) for r in rows] if active else row.document_snapshot
    total = sum((Decimal(r["freight_value"]) for r in docs), Decimal("0.00"))
    expected_total = None
    if active:
        expected = []
        for doc, source in zip(docs, rows, strict=True):
            value = expected_freight(db.get(Contract, source.contract_id), source)
            doc["expected_value"] = None if value is None else str(value)
            expected.append(value)
        if expected and all(value is not None for value in expected):
            expected_total = sum(expected, Decimal("0.00"))
    result.update(
        expected_total=None if expected_total is None else str(expected_total),
        divergence=None
        if expected_total is None
        else str(row.total_value - expected_total),
    )
    result.update(
        company_name=db.get(Company, row.company_id).trade_name,
        carrier_name=db.get(Company, row.carrier_company_id).trade_name,
        ctes=docs,
        cte_count=len(docs),
        ctes_total=str(total),
        difference=str(row.total_value - total),
    )
    return result


# Billed to the shipper and not yet settled: sent, under audit, divergent or
# approved but unpaid. Drafts, paid and cancelled invoices are not open.
OPEN_STATUSES = ("SUBMITTED", "UNDER_AUDIT", "DIVERGENT", "APPROVED_FOR_PAYMENT")


def sort_columns(profile):
    carrier = profile.profile_type.value == "CARRIER"
    return {
        "code": Invoice.invoice_number,
        "company": company_name(
            Invoice.company_id if carrier else Invoice.carrier_company_id
        ),
        "value": Invoice.total_value,
        "due": Invoice.due_date,
        "status": rank(
            Invoice.status,
            [
                "DRAFT",
                "SUBMITTED",
                "UNDER_AUDIT",
                "DIVERGENT",
                "APPROVED_FOR_PAYMENT",
                "PAID",
                "CANCELLED",
            ],
        ),
    }


# Columns derived from the invoice's documents and contracts, not stored.
DERIVED_COLUMNS = {
    "ctes": lambda item: item["cte_count"],
    "divergence": lambda item: (
        Decimal(item["difference"]) or Decimal(item["divergence"] or 0)
    ),
}


def listing(db, profile, filters):
    query = filtered_query(db, profile, filters)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    start = (filters.page - 1) * filters.page_size
    default = (Invoice.created_at.desc(), Invoice.id)
    if filters.sort.removeprefix("-") in DERIVED_COLUMNS:
        every = invoice_page_views(db, db.scalars(query.order_by(*default)).all())
        items = sorted_rows(every, filters.sort, DERIVED_COLUMNS)
        items = items[start : start + filters.page_size]
    else:
        rows = db.scalars(
            query.order_by(*ordering(filters.sort, sort_columns(profile), *default))
            .offset(start)
            .limit(filters.page_size)
        ).all()
        items = invoice_page_views(db, rows)
    return {
        "items": items,
        "total": total,
        "page": filters.page,
        "page_size": filters.page_size,
        "counts": {},
    }


def totals_by_status(db, profile, filters, statuses):
    """Count and invoiced value per status over every matching invoice."""
    visible = filtered_query(db, profile, filters).with_only_columns(Invoice.id)
    rows = db.execute(
        select(
            Invoice.status,
            func.count(),
            func.coalesce(func.sum(Invoice.total_value), 0),
        )
        .where(Invoice.id.in_(visible), Invoice.status.in_(statuses))
        .group_by(Invoice.status)
    ).all()
    return {status: (count, Decimal(value)) for status, count, value in rows}


def filtered_query(db, profile, filters):
    query = scoped_query(db, profile).join(
        Company, Company.id == Invoice.carrier_company_id
    )
    for key in ["company_id", "branch_id", "carrier_company_id", "status"]:
        if value := getattr(filters, key):
            column = getattr(Invoice, key)
            if profile.profile_type.value == "CARRIER" and key in {
                "company_id",
                "branch_id",
            }:
                column = (
                    Invoice.carrier_company_id
                    if key == "company_id"
                    else Invoice.carrier_branch_id
                )
            query = query.where(column == value)
    for key, column, comparison in [
        ("date_from", Invoice.issue_date, "ge"),
        ("date_to", Invoice.issue_date, "le"),
        ("due_from", Invoice.due_date, "ge"),
        ("due_to", Invoice.due_date, "le"),
    ]:
        if value := getattr(filters, key):
            query = query.where(
                column >= value if comparison == "ge" else column <= value
            )
    if filters.q:
        query = query.where(
            or_(
                Invoice.invoice_number.icontains(filters.q, autoescape=True),
                Company.trade_name.icontains(filters.q, autoescape=True),
            )
        )
    if filters.cte_validation_status:
        query = query.where(
            Invoice.id.in_(
                select(InvoiceCte.invoice_id)
                .join(Cte, Cte.id == InvoiceCte.cte_id)
                .where(Cte.validation_status == filters.cte_validation_status)
            )
        )
    return query


def eligible_documents(db, profile, ids, invoice_id=None):
    rows = db.scalars(
        ctes.scoped_query(db, profile)
        .where(Cte.id.in_(ids))
        .order_by(Cte.id)
        .with_for_update()
    ).all()
    if len(rows) != len(ids):
        raise HTTPException(404, "Documento não encontrado ou sem permissão.")
    if any(r.status != "REGISTERED" or not r.contract_id for r in rows):
        raise HTTPException(
            409, "CT-e cancelado, substituído ou sem associação não pode ser faturado."
        )
    contracts = [db.get(Contract, r.contract_id) for r in rows]
    first = contracts[0]

    def scope(c):
        return (c.company_id, c.branch_id, c.carrier_company_id, c.carrier_branch_id)

    if any(scope(c) != scope(first) for c in contracts):
        raise HTTPException(
            422, "Agrupe CT-es do mesmo Embarcador e contexto de filiais."
        )
    if any(
        r.carrier_company_id != c.carrier_company_id
        or r.shipper_company_id != c.company_id
        for r, c in zip(rows, contracts, strict=True)
    ):
        raise HTTPException(409, "Empresas do documento incompatíveis com o contrato.")
    links = select(InvoiceCte.cte_id).where(InvoiceCte.cte_id.in_(ids))
    if invoice_id:
        links = links.where(InvoiceCte.invoice_id != invoice_id)
    if db.scalar(links.limit(1)):
        raise HTTPException(409, "CT-e já vinculado a outra fatura.")
    return rows, first


def next_number(db, today):
    # Atomic upsert serializes numbering without MAX()+1 races.
    if db.bind.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    stmt = insert(InvoiceSequence).values(year=today.year, value=1)
    number = db.scalar(
        stmt.on_conflict_do_update(
            index_elements=[InvoiceSequence.year],
            set_={"value": InvoiceSequence.value + 1},
        ).returning(InvoiceSequence.value)
    )
    return f"FAT-{today.year}-{number:06d}"


def compose(db, row, rows):
    row.total_value = sum((r.freight_value for r in rows), Decimal("0.00"))
    row.document_snapshot = [
        CteOutput.model_validate(ctes.view(db, r)).model_dump(mode="json") for r in rows
    ]
    db.execute(delete(InvoiceCte).where(InvoiceCte.invoice_id == row.id))
    db.add_all([InvoiceCte(invoice_id=row.id, cte_id=r.id) for r in rows])


def create(db, profile, payload):
    require_carrier(profile)
    existing = db.scalar(
        select(Invoice).where(Invoice.request_id == payload.request_id)
    )
    if existing:
        return owned(db, profile, existing.id)
    rows, first = eligible_documents(db, profile, payload.cte_ids)
    today = datetime.now(UTC).date()
    if payload.due_date < today:
        raise HTTPException(422, "Vencimento anterior à emissão.")
    row = Invoice(
        request_id=payload.request_id,
        invoice_number=next_number(db, today),
        issue_date=today,
        due_date=payload.due_date,
        notes=payload.notes,
        total_value=sum((r.freight_value for r in rows), Decimal("0.00")),
        company_id=first.company_id,
        branch_id=first.branch_id,
        carrier_company_id=first.carrier_company_id,
        carrier_branch_id=first.carrier_branch_id,
        created_by=profile.id,
        document_snapshot=[],
    )
    db.add(row)
    try:
        db.flush()
        compose(db, row, rows)
        commit(db)
    except IntegrityError:
        db.rollback()
        existing = db.scalar(
            select(Invoice).where(Invoice.request_id == payload.request_id)
        )
        if existing:
            return owned(db, profile, existing.id)
        raise HTTPException(
            409, "Documento já faturado ou solicitação duplicada."
        ) from None
    db.refresh(row)
    return row


def update(db, profile, identifier, payload):
    require_carrier(profile)
    row = owned(db, profile, identifier, lock=True)
    if row.status != "DRAFT":
        raise HTTPException(409, "A composição só pode ser alterada em rascunho.")
    rows, first = eligible_documents(db, profile, payload.cte_ids, row.id)
    if (
        first.company_id,
        first.branch_id,
        first.carrier_company_id,
        first.carrier_branch_id,
    ) != (row.company_id, row.branch_id, row.carrier_company_id, row.carrier_branch_id):
        raise HTTPException(422, "Não é permitido trocar as empresas da cobrança.")
    if payload.due_date < row.issue_date:
        raise HTTPException(422, "Vencimento anterior à emissão.")
    row.due_date, row.notes = payload.due_date, payload.notes
    compose(db, row, rows)
    commit(db)
    return row


def transition(db, profile, identifier, status):
    require_carrier(profile)
    row = owned(db, profile, identifier, lock=True)
    if row.status == status:
        return row
    if row.status != "DRAFT" or status not in {"SUBMITTED", "CANCELLED"}:
        raise HTTPException(409, "Somente rascunho permite esta ação.")
    if status == "CANCELLED" and row.submitted_at is not None:
        raise HTTPException(409, "Cobrança devolvida deve ser corrigida e reenviada.")
    if status == "SUBMITTED":
        ids = [r.id for r in documents(db, row)]
        if not ids:
            raise HTTPException(409, "Selecione CT-es antes de enviar.")
        rows, _ = eligible_documents(db, profile, ids, row.id)
        compose(db, row, rows)
        row.submitted_at = datetime.now(UTC)
        correction = db.scalar(
            select(InvoiceCorrection).where(
                InvoiceCorrection.invoice_id == row.id,
                InvoiceCorrection.resubmitted_at.is_(None),
            )
        )
        if correction:
            correction.resubmitted_at = row.submitted_at
            correction.resubmitted_by = profile.id
    if status == "CANCELLED":
        # Only drafts may be cancelled; immutable snapshot retains their composition.
        db.execute(delete(InvoiceCte).where(InvoiceCte.invoice_id == row.id))
    row.status = status
    commit(db)
    return row
