"""Answers a ChatPlan from the records of the active company and branch.

Every entity is read through the same scoped query its own screen uses and
exposed with the same columns, so counting, summing, grouping and filtering are
written once and always run in the database.
"""

import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import String, and_, case, cast, func, null, or_, select

from app.models.audit import Audit
from app.models.contract import Contract
from app.models.cte import Cte
from app.models.invoice import Invoice
from app.models.issue import Issue
from app.models.quotation import Bid, Demand, Proposal
from app.repositories.quotation import (
    bid_status,
    demand_query,
    demand_status,
    opportunity_query,
    proposal_query,
    proposal_status,
)
from app.services import audits, contracts, ctes, invoices, issues
from app.services.chat_knowledge import plain
from app.services.chat_parser import STATES, Question
from app.services.sorting import company_name

ZONE = ZoneInfo("America/Sao_Paulo")
SHOWN = 5
LISTED = 10
NO_AMOUNT = ("DRAFT", "CANCELLED", "SUBSTITUTED")


def today():
    return datetime.now(ZONE).date()


def money(value):
    text = f"{Decimal(str(value)):,.2f}"
    return "R$ " + text.replace(",", "_").replace(".", ",").replace("_", ".")


def quantity(value):
    text = f"{Decimal(str(value)):,.3f}".rstrip("0").rstrip(".")
    return text.replace(",", "_").replace(".", ",").replace("_", ".")


@dataclass(frozen=True)
class Subject:
    intent: str
    one: str
    many: str
    # How the creation and the due date are described ("criado", "com vigência").
    created: str
    due: str
    statuses: dict[str, str]
    link: tuple[str, str]
    feminine: bool = False
    # Statuses reached by one word of the question.
    groups: dict[str, tuple[str, ...]] | None = None


def subject(entity, carrier):
    root = "/carrier" if carrier else "/app"
    return {
        "DEMAND": Subject(
            "DEMAND_STATUS",
            "demanda",
            "demandas",
            "criada",
            "com carregamento",
            {
                "DRAFT": "em rascunho",
                "QUOTATION": "em cotação",
                "DECISION": "em decisão",
            },
            ("Abrir demandas", "/app/demands"),
            True,
            # Same rule as the dashboard: drafts and active quotations are open.
            {"OPEN": ("DRAFT", "QUOTATION")},
        ),
        "BID": Subject(
            "BID_STATUS",
            "oportunidade" if carrier else "Bid",
            "oportunidades" if carrier else "Bids",
            "publicada" if carrier else "publicado",
            "com encerramento",
            {
                "DRAFT": "em rascunho",
                "OPEN": "abertas" if carrier else "abertos",
                "UNDER_REVIEW": "em análise",
                "AWARDED": "com proposta selecionada",
                "CLOSED": "encerradas" if carrier else "encerrados",
                "CANCELLED": "canceladas" if carrier else "cancelados",
            },
            ("Abrir oportunidades", "/carrier/opportunities")
            if carrier
            else ("Abrir demandas e Bids", "/app/demands"),
            carrier,
        ),
        "PROPOSAL": Subject(
            "PROPOSAL_STATUS",
            "proposta",
            "propostas",
            "enviada" if carrier else "recebida",
            "com validade",
            {
                "SUBMITTED": "em análise",
                "SELECTED": "selecionadas",
                "NOT_SELECTED": "não selecionadas",
                "EXPIRED": "expiradas",
                "WITHDRAWN": "retiradas",
            },
            ("Abrir propostas", "/carrier/proposals")
            if carrier
            else ("Abrir demandas e Bids", "/app/demands"),
            True,
        ),
        "CONTRACT": Subject(
            "CONTRACT_STATUS",
            "contrato",
            "contratos",
            "criado",
            "com fim da vigência",
            {
                "DRAFT": "em rascunho",
                "ACTIVE": "ativos",
                "COMPLETED": "concluídos",
                "EXPIRED": "expirados",
                "CANCELLED": "cancelados",
            },
            ("Abrir contratos", f"{root}/contracts"),
        ),
        "CTE": Subject(
            "CTE_STATUS",
            "CT-e",
            "CT-es",
            "emitido",
            "emitido",
            {
                "PENDING": "pendentes de conferência",
                "VALID": "válidos",
                "DIVERGENT": "com divergência",
                "CANCELLED": "cancelados",
                "SUBSTITUTED": "substituídos",
            },
            ("Abrir documentos", "/carrier/documents")
            if carrier
            else ("Abrir CT-es", "/app/ctes"),
        ),
        "INVOICE": Subject(
            "INVOICE_STATUS",
            "fatura",
            "faturas",
            "criada" if carrier else "recebida",
            "com vencimento",
            {
                "DRAFT": "em rascunho",
                "SUBMITTED": "enviadas",
                "UNDER_AUDIT": "em auditoria",
                "DIVERGENT": "com divergência",
                "APPROVED_FOR_PAYMENT": "aprovadas para pagamento",
                "PAID": "pagas",
                "CANCELLED": "canceladas",
                "OPEN": "em aberto",
                "OVERDUE": "vencidas e não pagas",
            },
            ("Abrir faturamento" if carrier else "Abrir faturas", f"{root}/invoices"),
            True,
            {"OPEN": invoices.OPEN_STATUSES, "OVERDUE": invoices.OPEN_STATUSES},
        ),
        "AUDIT": Subject(
            "AUDIT_STATUS",
            "auditoria",
            "auditorias",
            "realizada",
            "realizada",
            {
                "PENDING": "pendentes",
                "UNDER_REVIEW": "em análise",
                "APPROVED": "aprovadas",
                "DIVERGENT": "com divergência",
            },
            ("Abrir auditorias", "/app/audits"),
            True,
        ),
        "ISSUE": Subject(
            "ISSUE_STATUS",
            "pendência",
            "pendências",
            "aberta",
            "com prazo",
            {
                "OPEN": "abertas",
                "IN_PROGRESS": "em tratamento",
                "RESOLVED": "resolvidas",
                "CANCELLED": "canceladas",
                "OVERDUE": "com prazo vencido",
            },
            ("Abrir pendências", f"{root}/issues"),
            True,
            {"OPEN": ("OPEN", "IN_PROGRESS"), "OVERDUE": ("OPEN", "IN_PROGRESS")},
        ),
    }[entity]


def _source(db, profile, members, entity, scope):
    """The scoped query of the entity, and its columns under common names."""
    carrier = profile.profile_type.value == "CARRIER"
    company_id, branch_id = scope
    snapshot = Contract.commercial_snapshot
    party = snapshot["company_name" if carrier else "carrier_name"].as_string()
    trip = dict(
        origin=snapshot["origin"].as_string(),
        destination=snapshot["destination"].as_string(),
        product=snapshot["product"].as_string(),
        unit=snapshot["unit"].as_string(),
    )
    demand = dict(
        origin=Demand.origin,
        destination=Demand.destination,
        product=Demand.product,
        volume=Demand.volume,
        unit=Demand.unit,
    )
    own_demand = and_(Demand.company_id == company_id, Demand.branch_id == branch_id)
    own_invoice = (
        and_(
            Invoice.carrier_company_id == company_id,
            Invoice.carrier_branch_id == branch_id,
        )
        if carrier
        else and_(Invoice.company_id == company_id, Invoice.branch_id == branch_id)
    )
    own_contract = (
        and_(
            Contract.carrier_company_id == company_id,
            Contract.carrier_branch_id == branch_id,
        )
        if carrier
        else and_(Contract.company_id == company_id, Contract.branch_id == branch_id)
    )
    invoice_party = company_name(
        Invoice.company_id if carrier else Invoice.carrier_company_id
    )
    if entity == "DEMAND":
        return demand_query(members).where(own_demand), dict(
            target=Demand.id,
            code=Demand.code,
            status=demand_status(),
            created=Demand.created_at,
            due=Demand.loading_date,
            **demand,
        )
    if entity == "BID":
        query = (
            opportunity_query(members)
            if carrier
            else select(Bid)
            .join(Demand, Demand.id == Bid.demand_id)
            .where(own_demand, Demand.id.in_(_ids(demand_query(members), Demand)))
        )
        return query, dict(
            target=Bid.id if carrier else Demand.id,
            code=Bid.code,
            status=bid_status(),
            **({"party": company_name(Demand.company_id)} if carrier else {}),
            created=func.coalesce(Bid.publication_date, Bid.created_at),
            due=Bid.deadline,
            **demand,
        )
    if entity == "PROPOSAL":
        query = (
            proposal_query(members).where(
                Proposal.carrier_company_id == company_id,
                Proposal.carrier_branch_id == branch_id,
            )
            if carrier
            else select(Proposal)
            .join(Bid, Bid.id == Proposal.bid_id)
            .join(Demand, Demand.id == Bid.demand_id)
            .where(own_demand, Demand.id.in_(_ids(demand_query(members), Demand)))
        )
        return query, dict(
            target=Bid.id if carrier else Demand.id,
            code=Proposal.code,
            status=proposal_status(),
            party=company_name(
                Demand.company_id if carrier else Proposal.carrier_company_id
            ),
            value=Proposal.freight_value,
            created=Proposal.created_at,
            due=Proposal.validity_date,
            **(demand | {"volume": Proposal.available_capacity}),
        )
    if entity == "CONTRACT":
        return contracts.scoped_query(db, profile).where(own_contract), dict(
            target=Contract.id,
            code=Contract.contract_number,
            status=contracts.contract_status(),
            party=party,
            value=Contract.freight_value,
            volume=Contract.contracted_volume,
            created=Contract.created_at,
            due=Contract.valid_until,
            **trip,
        )
    if entity == "CTE":
        query = (
            ctes.scoped_query(db, profile)
            .join(Contract, Contract.id == Cte.contract_id)
            .where(own_contract, ctes.documented())
        )
        return query, dict(
            target=Cte.id,
            code=Cte.number,
            status=case(
                (Cte.status != "REGISTERED", Cte.status),
                (Cte.has_divergence.is_(True), "DIVERGENT"),
                else_=Cte.validation_status,
            ),
            party=party,
            value=Cte.freight_value,
            volume=Cte.volume,
            created=Cte.issue_date,
            due=Cte.issue_date,
            **trip,
        )
    if entity == "INVOICE":
        return invoices.scoped_query(db, profile).where(own_invoice), dict(
            target=Invoice.id,
            code=Invoice.invoice_number,
            status=Invoice.status,
            party=invoice_party,
            value=Invoice.total_value,
            created=Invoice.created_at if carrier else Invoice.submitted_at,
            due=Invoice.due_date,
        )
    if entity == "AUDIT":
        query = (
            audits.scoped(db, profile)
            .join(Invoice, Invoice.id == Audit.invoice_id)
            .where(own_invoice, Audit.id.in_(audits.latest_ids()))
        )
        return query, dict(
            target=Audit.id,
            code=Audit.code,
            status=Audit.status,
            party=invoice_party,
            value=Audit.difference,
            created=Audit.created_at,
            due=Audit.created_at,
        )
    query = issues.scoped(db, profile).join(Invoice, Invoice.id == Audit.invoice_id)
    return query.where(own_invoice), dict(
        target=Issue.id,
        code=Issue.code,
        status=Issue.status,
        party=invoice_party,
        severity=Issue.severity,
        created=Issue.created_at,
        due=Issue.due_date,
    )


def _ids(query, model):
    return query.with_only_columns(model.id)


TEXT_COLUMNS = ("party", "origin", "destination", "product")


def _rows(db, profile, members, entity, scope):
    query, columns = _source(db, profile, members, entity, scope)
    names = (
        "target code status party origin destination product unit severity value "
        "volume created due"
    ).split()
    fields = [
        (
            columns[name]
            if name in columns and name != "party"
            else cast(columns.get(name, null()), String)
        ).label(name)
        for name in names
    ]
    return query.with_only_columns(*fields).subquery(), set(columns)


def _between(column, kind, start, end):
    """Days of São Paulo, for columns that store a date or an instant."""
    conditions = []
    if kind == "date":
        if start:
            conditions.append(column >= start)
        if end:
            conditions.append(column <= end)
        return conditions
    if start:
        conditions.append(column >= datetime.combine(start, time.min, ZONE))
    if end:
        conditions.append(
            column < datetime.combine(end + timedelta(days=1), time.min, ZONE)
        )
    return conditions


DATE_COLUMNS = {
    "DEMAND": {"due"},
    "PROPOSAL": {"due"},
    "CONTRACT": {"due"},
    "CTE": {"created", "due"},
    "INVOICE": {"due"},
    "ISSUE": {"due"},
}


def _words(value):
    return set(re.findall(r"[a-z0-9]+", plain(value or "")))


def _text_filter(db, rows, question):
    """Match the leftover words against what the records really contain."""
    words = [*question.plan.text, *question.candidates]
    if not words:
        return [], [], []
    columns = [rows.c[name] for name in TEXT_COLUMNS]
    known = defaultdict(set)
    for record in db.execute(select(*columns).distinct()):
        for name, value in zip(TEXT_COLUMNS, record, strict=True):
            if value:
                known[name].add(value)
    conditions, matched, missing = [], [], []
    for word in dict.fromkeys(words):
        # A state is only the last part of "Cidade/UF".
        names = ("origin", "destination") if word in STATES else TEXT_COLUMNS
        found = {
            name: [value for value in known[name] if word in _words(value)]
            for name in names
        }
        if word in question.destinations and found.get("destination"):
            found = {"destination": found["destination"]}
        clauses = [rows.c[name].in_(values) for name, values in found.items() if values]
        if clauses:
            conditions.append(or_(*clauses))
            matched.append(word)
        elif word in question.names or word in question.plan.text:
            missing.append(question.names.get(word, word))
    return conditions, matched, missing


def _day(value):
    return value.strftime("%d/%m/%Y")


MONTHS = (
    "janeiro fevereiro março abril maio junho julho agosto setembro outubro "
    "novembro dezembro"
).split()


def period_label(start, end):
    now = today()
    if start and end:
        relative = {0: "hoje", -1: "ontem", 1: "amanhã"}
        if start == end:
            name = relative.get((start - now).days)
            return f"{name} ({_day(start)})" if name else f"em {_day(start)}"
        if start.day == 1 and (end + timedelta(days=1)).day == 1:
            if (start.year, start.month) == (end.year, end.month):
                return f"em {MONTHS[start.month - 1]} de {start.year}"
            if (start.month, end.month) == (1, 12) and start.year == end.year:
                return f"em {start.year}"
        return f"de {_day(start)} a {_day(end)}"
    if start:
        return f"a partir de {_day(start)}"
    return f"até {_day(end)}" if end else ""


def _singular(phrase):
    return re.sub(r"(?<=[oae])s\b", "", phrase)


def answer(db, profile, members, scope, question: Question):
    plan = question.plan
    carrier = profile.profile_type.value == "CARRIER"
    about = subject(plan.entity, carrier)
    rows, available = _rows(db, profile, members, plan.entity, scope)
    label, to = about.link
    result = dict(
        intent=about.intent,
        items=[],
        links=[{"label": label, "to": to}],
        examples=[],
        source="PROA",
    )
    conditions, matched, missing = _text_filter(db, rows, question)
    if missing:
        names = ", ".join(f"“{name}”" for name in missing)
        return result | {
            "answer": f"Não encontrei {names} em {about.many} desta filial."
        }

    if plan.code:
        conditions.append(func.upper(rows.c.code) == plan.code)
    state = plan.status if plan.status in _known(about) else None
    if state:
        conditions.append(rows.c.status.in_((about.groups or {}).get(state, (state,))))
    if state == "OVERDUE":
        conditions.append(rows.c.due < today())
    if plan.critical and plan.entity == "ISSUE":
        conditions.append(rows.c.severity == "CRITICAL")
    by_due = plan.date_field == "DUE"
    column = "due" if by_due else "created"
    kind = "date" if column in DATE_COLUMNS.get(plan.entity, set()) else "instant"
    conditions += _between(rows.c[column], kind, plan.date_from, plan.date_to)

    period = period_label(plan.date_from, plan.date_to)
    amount = "volume" if plan.measure == "VOLUME" else "value"
    calculates = plan.operation in {"SUM", "AVERAGE", "HIGHEST", "LOWEST"}
    if calculates and amount not in available:
        noun = "volume" if amount == "volume" else "valor de frete"
        return result | {
            "answer": f"{about.many.capitalize()} não têm {noun} registrado. "
            "Pergunte pelos contratos, CT-es ou faturas."
        }
    if calculates and not state:
        conditions.append(rows.c.status.not_in(NO_AMOUNT))

    def describe(count):
        noun = about.one if count == 1 else about.many
        parts = [noun]
        if plan.critical and plan.entity == "ISSUE":
            parts.append("crítica" if count == 1 else "críticas")
        if state:
            phrase = _phrase(about, state)
            parts.append(_singular(phrase) if count == 1 else phrase)
        if period:
            verb = about.due if by_due else about.created
            plural = "" if count == 1 or " " in verb else "s"
            parts += [verb + plural, period]
        if matched:
            ending = ("a" if about.feminine else "o") + ("" if count == 1 else "s")
            names = " ".join(
                question.names.get(word, word.upper() if word in STATES else word)
                for word in matched
            )
            parts.append(f"relacionad{ending} a {names}")
        return " ".join(parts)

    count, total = db.execute(
        select(func.count(), func.sum(rows.c.value) if "value" in available else null())
        .select_from(rows)
        .where(*conditions)
    ).one()
    # What was understood comes back, so the next question can build on it.
    result["plan"] = plan.model_copy(update={"text": matched}).model_dump(
        mode="json", exclude_defaults=True
    ) | {"entity": plan.entity}
    if not count:
        if plan.code:
            return result | {
                "answer": f"Não encontrei {plan.code} nesta filial.",
                "links": [],
            }
        nothing = "Nenhuma" if about.feminine else "Nenhum"
        return result | {"answer": f"{nothing} {describe(1)}."}

    order = {
        "HIGHEST": rows.c[amount].desc(),
        "LOWEST": rows.c[amount].asc(),
    }.get(plan.operation, rows.c.due.asc() if by_due else rows.c.created.desc())

    def listed(limit):
        found = db.execute(
            select(rows)
            .where(*conditions)
            .order_by(order.nulls_last(), rows.c.code)
            .limit(limit)
        ).mappings()
        return [_item(row, plan.entity, about, carrier) for row in found]

    if plan.code:
        item = listed(1)[0]
        return result | {
            "answer": f"{plan.code} está {item['status_label'].lower()}.",
            "items": [item],
            "links": [],
        }
    if plan.operation == "GROUP":
        return result | _grouped(db, rows, conditions, plan, about, available, describe)
    if plan.operation in {"SUM", "AVERAGE"}:
        return result | _totals(
            db, rows, conditions, plan, about, amount, describe, count
        )
    if plan.operation in {"HIGHEST", "LOWEST"}:
        items = listed(SHOWN)
        edge = "maior" if plan.operation == "HIGHEST" else "menor"
        shown = items[0]["value"] if amount == "value" else items[0]["volume"]
        return result | {
            "answer": f"O {edge} {'valor' if amount == 'value' else 'volume'} é "
            f"{shown}, de {items[0]['code']}, entre {count} {describe(count)}.",
            "items": items,
        }
    if plan.operation == "LATEST":
        items = listed(SHOWN)
        article = "A" if about.feminine else "O"
        return result | {
            "answer": f"{article} {about.one} mais recente é {items[0]['code']}, "
            f"de {items[0]['created']}.",
            "items": items,
        }

    text = f"{count} {describe(count)}"
    if total and plan.entity not in {"AUDIT", "PROPOSAL"}:
        text += f", somando {money(total)}" if count > 1 else f", de {money(total)}"
    text += "."
    if not state and count > 1:
        parts = []
        for key, number in _by_status(db, rows, conditions):
            phrase = _phrase(about, key)
            parts.append(f"{number} {phrase if number > 1 else _singular(phrase)}")
        text += f" Por situação: {', '.join(parts)}."
    limit = SHOWN if plan.operation == "COUNT" else LISTED
    if count > limit:
        text += f" Veja {'as' if about.feminine else 'os'} {limit} "
        text += (
            "primeiros"
            if by_due and not about.feminine
            else ("primeiras" if by_due else "mais recentes")
        )
        text += ":"
    return result | {"answer": text, "items": listed(limit)}


def _known(about):
    return {*about.statuses, *(about.groups or {})}


def _phrase(about, status):
    if status in about.statuses:
        return about.statuses[status]
    return {"OPEN": "abertas" if about.feminine else "abertos"}.get(status, status)


def _by_status(db, rows, conditions):
    return db.execute(
        select(rows.c.status, func.count())
        .where(*conditions)
        .group_by(rows.c.status)
        .order_by(func.count().desc(), rows.c.status)
    ).all()


def _item(row, entity, about, carrier):
    root = "/carrier" if carrier else "/app"
    path = {
        "DEMAND": "/app/demands/{}",
        "BID": "/carrier/opportunities/{}" if carrier else "/app/demands/{}",
        "PROPOSAL": "/carrier/opportunities/{}"
        if carrier
        else "/app/demands/{}/proposals",
        "CONTRACT": root + "/contracts/{}",
        "CTE": "/carrier/documents/{}" if carrier else "/app/ctes/{}",
        "INVOICE": root + "/invoices/{}",
        "AUDIT": "/app/audits/{}",
        "ISSUE": root + "/issues/{}",
    }[entity]
    phrase = _singular(_phrase(about, row["status"]))
    item = dict(
        id=str(row["target"]),
        to=path.format(row["target"]),
        code=row["code"],
        status=row["status"],
        status_label=phrase[:1].upper() + phrase[1:],
        created=_moment(row["created"]),
    )
    if row["party"]:
        item["party"] = row["party"]
    if row["origin"]:
        item["route"] = f"{row['origin']} → {row['destination']}"
    if row["value"] is not None:
        item["value"] = money(row["value"])
    if row["volume"] is not None:
        item["volume"] = f"{quantity(row['volume'])} {row['unit']}"
    if row["due"] and entity not in {"CTE", "AUDIT"}:
        prefix = re.sub(r"^com ", "", about.due)
        item["due"] = f"{prefix[:1].upper()}{prefix[1:]}: {_moment(row['due'])}"
    return item


def _moment(value):
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=ZoneInfo("UTC"))
        value = value.astimezone(ZONE)
    return _day(value) if value else ""


def _totals(db, rows, conditions, plan, about, amount, describe, count):
    function = func.sum if plan.operation == "SUM" else func.avg
    column = rows.c[amount]
    by_unit = amount == "volume"
    key = rows.c.unit if by_unit else rows.c.status

    def shown(value, unit=""):
        return f"{quantity(value or 0)} {unit}" if by_unit else money(value or 0)

    parts = db.execute(
        select(key, func.count(), function(column))
        .where(*conditions)
        .group_by(key)
        .order_by(func.count().desc(), key)
    ).all()
    if by_unit:
        main = " e ".join(shown(value, unit) for unit, _, value in parts)
        items = []
    else:
        main = money(db.scalar(select(function(column)).where(*conditions)) or 0)
        items = [
            {
                "metric": f"{_phrase(about, status).capitalize()} ({number})",
                "value": shown(value),
            }
            for status, number, value in parts
        ]
    average = "em média, em" if plan.operation == "AVERAGE" else "em"
    text = f"{main} {average} {count} {describe(count)}."
    if plan.entity == "INVOICE":
        text += " É o valor cobrado, não a diferença apontada pela auditoria."
    elif plan.entity == "CONTRACT" and not by_unit:
        text += " É o valor contratado, não o que já foi pago."
    elif plan.entity == "AUDIT":
        text += " É a diferença entre o cobrado e o esperado."
    return {"answer": text, "items": items}


def _grouped(db, rows, conditions, plan, about, available, describe):
    if plan.group_by == "STATUS":
        keys = [rows.c.status]
    elif plan.group_by == "ROUTE":
        keys = [rows.c.origin, rows.c.destination]
    else:
        keys = [rows.c.party if plan.group_by == "PARTY" else rows.c.product]
    if {"PARTY": "party", "ROUTE": "origin", "PRODUCT": "product"}.get(
        plan.group_by, "status"
    ) not in available:
        return {
            "answer": f"Não é possível separar {about.many} dessa forma.",
        }
    value = func.sum(rows.c.value) if "value" in available else null()
    found = db.execute(
        select(
            *keys,
            func.count().label("number"),
            value.label("total"),
            # Over every group, including those past the limit below.
            func.sum(func.count()).over().label("overall"),
        )
        .where(*conditions)
        .group_by(*keys)
        .order_by(func.count().desc(), *keys)
        .limit(LISTED)
    ).all()
    items = []
    for row in found:
        name = " → ".join(str(part or "Não informado") for part in row[: len(keys)])
        if plan.group_by == "STATUS":
            name = _phrase(about, row[0]).capitalize()
        detail = f" • {money(row.total)}" if row.total is not None else ""
        items.append({"metric": name, "value": f"{row.number}{detail}"})
    total = int(found[0].overall)
    first = items[0]
    return {
        "answer": f"{first['metric']} lidera, com {found[0].number} de {total} "
        f"{describe(total)}."
        if len(items) > 1
        else f"{total} {describe(total)}, em {first['metric']}.",
        "items": items,
    }
