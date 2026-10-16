"""Period analytics from authorized records, with explicit comparable cohorts."""

from collections import Counter, defaultdict
from datetime import UTC, datetime, time, timedelta
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import or_, select

from app.models.audit import Audit
from app.models.company import Company
from app.models.contract import Contract
from app.models.invoice import Invoice
from app.services import contracts, invoices, issues
from app.services.analytics_operations import operations
from app.services.master_data import scoped_members

ZERO = Decimal("0")


def rows(db, query):
    result = list(db.scalars(query.limit(20001)))
    if len(result) > 20000:
        raise HTTPException(
            422,
            "Reduza o período ou refine os filtros para analisar até 20 mil registros.",
        )
    return result


def analytics(db, profile, filters):
    if profile.profile_type.value not in {"SHIPPER", "CARRIER"}:
        raise HTTPException(403, "Perfil sem painel operacional.")
    members = scoped_members(db, profile, filters.company_id, filters.branch_id)
    carrier = profile.profile_type.value == "CARRIER"
    if carrier and filters.carrier_company_id not in {None, filters.company_id}:
        raise HTTPException(403, "Transportadora não autorizada.")
    end = datetime.combine(filters.date_to + timedelta(days=1), time.min, UTC)
    start = datetime.combine(filters.date_from, time.min, UTC)
    prior = start - (end - start)
    cq = contracts.scoped_query(db, profile).where(
        (Contract.carrier_company_id if carrier else Contract.company_id)
        == filters.company_id,
        (Contract.carrier_branch_id if carrier else Contract.branch_id)
        == filters.branch_id,
    )
    carrier_contract_ids = cq.with_only_columns(Contract.carrier_company_id)
    if filters.carrier_company_id:
        cq = cq.where(Contract.carrier_company_id == filters.carrier_company_id)
    if filters.contract_status:
        cq = cq.where(contracts.contract_status() == filters.contract_status)
    if filters.vehicle_type_id:
        cq = cq.where(Contract.vehicle_type_id == filters.vehicle_type_id)
    if filters.pricing_basis:
        cq = cq.where(Contract.pricing_basis == filters.pricing_basis)
    for key in ["origin", "destination"]:
        if value := getattr(filters, key):
            cq = cq.where(
                Contract.commercial_snapshot[key]
                .as_string()
                .icontains(value, autoescape=True)
            )
    iq = invoices.scoped_query(db, profile).where(
        (Invoice.carrier_company_id if carrier else Invoice.company_id)
        == filters.company_id,
        (Invoice.carrier_branch_id if carrier else Invoice.branch_id)
        == filters.branch_id,
    )
    carrier_invoice_ids = iq.with_only_columns(Invoice.carrier_company_id)
    carrier_options = list(
        db.execute(
            select(Company.id, Company.code, Company.trade_name)
            .where(
                or_(
                    Company.id.in_(carrier_contract_ids),
                    Company.id.in_(carrier_invoice_ids),
                )
            )
            .order_by(Company.trade_name, Company.id)
        )
    )
    if filters.carrier_company_id:
        iq = iq.where(Invoice.carrier_company_id == filters.carrier_company_id)
    if filters.invoice_status:
        iq = iq.where(Invoice.status == filters.invoice_status)
    # Operational filters affect contracts; invoices retain their complete composition.
    contract_rows = rows(
        db, cq.where(Contract.created_at >= prior, Contract.created_at < end)
    )
    invoice_rows = rows(
        db, iq.where(Invoice.created_at >= prior, Invoice.created_at < end)
    )

    def current(row):
        return row.created_at.replace(tzinfo=UTC) >= start

    cs = [r for r in contract_rows if current(r)]
    ins = [r for r in invoice_rows if current(r)]
    pcs = [r for r in contract_rows if not current(r)]
    pins = [r for r in invoice_rows if not current(r)]

    def metrics(c, i):
        accepted = [r for r in c if r.status not in {"DRAFT", "CANCELLED"}]
        tonne = [r for r in accepted if r.price_per_ton is not None]
        volume = sum((r.contracted_volume for r in tonne), ZERO)
        return {
            "contracted_freight": str(sum((r.freight_value for r in accepted), ZERO)),
            "contracted_volume_t": str(volume),
            "consumed_volume_t": str(sum((r.consumed_volume for r in tonne), ZERO)),
            "average_per_ton": str(
                (sum((r.freight_value for r in tonne), ZERO) / volume).quantize(
                    Decimal(".01")
                )
            )
            if volume
            else None,
            "contracts": len(c),
            "invoices": len(i),
            "invoiced_value": str(
                sum(
                    (
                        r.total_value
                        for r in i
                        if r.submitted_at and r.status != "CANCELLED"
                    ),
                    ZERO,
                )
            ),
        }

    invoice_ids = [r.id for r in ins]
    audits = (
        rows(
            db,
            select(Audit)
            .where(Audit.invoice_id.in_(invoice_ids))
            .order_by(Audit.created_at.desc(), Audit.id.desc()),
        )
        if invoice_ids
        else []
    )
    latest = {}
    for audit in audits:
        latest.setdefault(audit.invoice_id, audit)
    # Only the most recent audit counts; previous divergences remain historical.
    difference = sum(
        (abs(a.difference) for a in latest.values() if a.difference is not None), ZERO
    )
    issue_rows = (
        rows(db, issues.scoped(db, profile).where(Audit.invoice_id.in_(invoice_ids)))
        if invoice_ids
        else []
    )
    resolved = [
        (
            r.resolved_at.replace(tzinfo=UTC) - r.created_at.replace(tzinfo=UTC)
        ).total_seconds()
        / 3600
        for r in issue_rows
        if r.resolved_at
    ]
    monthly = defaultdict(
        lambda: {"contracted": ZERO, "invoiced": ZERO, "contracts": 0, "invoices": 0}
    )
    ranking = defaultdict(lambda: {"contracts": 0, "value": ZERO})
    for c in cs:
        if c.status not in {"DRAFT", "CANCELLED"}:
            month = c.created_at.strftime("%Y-%m")
            monthly[month]["contracted"] += c.freight_value
            monthly[month]["contracts"] += 1
            ranking[c.carrier_company_id]["contracts"] += 1
            ranking[c.carrier_company_id]["value"] += c.freight_value
    for i in ins:
        if i.submitted_at and i.status != "CANCELLED":
            month = i.created_at.strftime("%Y-%m")
            monthly[month]["invoiced"] += i.total_value
            monthly[month]["invoices"] += 1
    names = (
        {
            r.id: r.trade_name
            for r in db.scalars(select(Company).where(Company.id.in_(ranking)))
        }
        if ranking
        else {}
    )
    return {
        "carrier_options": [
            {"id": str(id), "code": code, "name": name}
            for id, code, name in carrier_options
        ],
        "operations": operations(db, members, carrier, filters, start, end),
        "period": {
            "from": str(filters.date_from),
            "to": str(filters.date_to),
            "basis": "Data de criação UTC; estado atual dos registros.",
        },
        "current": metrics(cs, ins),
        "previous": metrics(pcs, pins),
        "monthly": [
            {
                "month": m,
                **{k: str(v) if isinstance(v, Decimal) else v for k, v in vals.items()},
            }
            for m, vals in sorted(monthly.items())
        ],
        "contract_status": dict(Counter(contracts.view(r)["status"] for r in cs)),
        "invoice_status": dict(Counter(r.status for r in ins)),
        "issue_severity": dict(
            Counter(
                r.severity for r in issue_rows if r.status in {"OPEN", "IN_PROGRESS"}
            )
        ),
        "financial_difference": str(difference),
        "average_resolution_hours": round(sum(resolved) / len(resolved), 2)
        if resolved
        else None,
        "carriers": [
            {
                "id": str(k),
                "name": names[k],
                "contracts": v["contracts"],
                "value": str(v["value"]),
            }
            for k, v in sorted(ranking.items(), key=lambda item: -item[1]["value"])
        ],
        "invoice_details": [
            {
                "id": str(i.id),
                "number": i.invoice_number,
                "status": i.status,
                "value": str(i.total_value),
                "difference": str(latest[i.id].difference)
                if i.id in latest and latest[i.id].difference is not None
                else None,
            }
            for i in ins
        ],
        "limitations": [
            (
                "Economia, custo/km, tonelada-km, viagens e atrasos indisponíveis "
                "sem base comparável ou eventos operacionais suficientes."
            ),
            (
                "Filtros de rota, veículo e modalidade aplicam-se aos contratos; "
                "faturas mantêm a composição integral da empresa/filial "
                "e transportadora selecionadas."
            ),
            (
                "Volume em toneladas inclui somente contratos com preço/t "
                "registrado. Consumo contratual não comprova entrega física."
            ),
            (
                "Comparação mensal contratado/faturado usa coortes por criação; "
                "não representa conciliação de documentos."
            ),
        ],
    }
