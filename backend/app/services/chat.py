"""Deterministic intents, no arbitrary SQL or model-generated authorization."""

import re
import unicodedata
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.models.user_profile import ProfileType
from app.schemas.audit import AuditFilters
from app.schemas.contract import ContractFilters
from app.schemas.cte import CteFilters
from app.schemas.invoice import InvoiceFilters
from app.schemas.issue import IssueFilters
from app.schemas.prospecting import ProspectFilters
from app.schemas.quotation import ListFilters
from app.services import audits, contracts, ctes, invoices, issues, prospecting
from app.services.antt import calculate_stored
from app.services.master_data import scoped_members
from app.services.quotation_lists import listing

EXAMPLES = [
    "Quantas demandas estão abertas?",
    "Quantas ofertas recebemos?",
    "Quais propostas de transportadoras recebemos?",
    "Quais Bids vencem esta semana?",
    "Quais contratos estão ativos?",
    "Tenho faturas com divergência?",
    "Quais pendências críticas estão abertas?",
    "Qual o Piso ANTT desta operação?",
]


def normalize(text):
    return "".join(
        c
        for c in unicodedata.normalize("NFD", text.lower())
        if not unicodedata.combining(c)
    )


def respond(db, profile, payload):
    members = scoped_members(db, profile, payload.company_id, payload.branch_id)
    message = normalize(payload.message)
    carrier = profile.profile_type == ProfileType.CARRIER
    scope = dict(
        company_id=payload.company_id, branch_id=payload.branch_id, page_size=10
    )
    intent, result, label = "UNKNOWN", None, ""
    if re.search(r"\b(aprove|autorize|cancele|exclua|altere|contrate)\b", message):
        return dict(
            intent="READ_ONLY",
            answer="O chatbot realiza consultas e orientações. "
            "Nenhuma aprovação, contratação ou alteração foi executada. "
            "Utilize a tela correspondente para revisar as evidências "
            "e confirmar a ação.",
            items=[],
            links=[],
            examples=EXAMPLES,
        )
    if "resumo financeiro" in message:
        from app.schemas.analytics import AnalyticsFilters
        from app.services.analytics import analytics

        today = datetime.now(ZoneInfo("America/Sao_Paulo")).date()
        report = analytics(
            db,
            profile,
            AnalyticsFilters(
                company_id=payload.company_id,
                branch_id=payload.branch_id,
                date_from=today.replace(day=1),
                date_to=today,
            ),
        )
        current = report["current"]

        def brl(value):
            return (
                f"{Decimal(str(value)):,.2f}".replace(",", "_")
                .replace(".", ",")
                .replace("_", ".")
            )

        return dict(
            intent="FINANCIAL_SUMMARY",
            answer="Neste mês, no contexto ativo: "
            f"R$ {brl(current['contracted_freight'])} "
            f"em fretes contratados e R$ {brl(current['invoiced_value'])} faturados. "
            "Período pela criação dos registros. Valores contratados e faturados "
            "não representam pagamentos realizados.",
            items=[],
            links=[
                {
                    "label": "Abrir análise por período",
                    "to": "/carrier" if carrier else "/app",
                }
            ],
            examples=[],
        )
    if "antt" in message or "piso" in message:
        if payload.antt is None:
            return dict(
                intent="ANTT_CALCULATION",
                answer="Informe tabela, carga, eixos, "
                "veículo e distância confirmada no simulador ANTT.",
                links=[{"label": "Simular Piso ANTT", "to": "/app/intelligence/antt"}]
                if not carrier
                else [],
                items=[],
                examples=EXAMPLES,
            )
        floor = calculate_stored(
            db, profile, payload.antt, payload.company_id, payload.branch_id
        )
        return dict(
            intent="ANTT_CALCULATION",
            answer=f"Piso com parcelas informadas: R$ {floor.total_with_additions}. "
            f"Ida: R$ {floor.floor_total}; retorno: R$ {floor.empty_return_cost}; "
            f"pedágio: R$ {floor.parameters.toll_value}. "
            f"{floor.parameters.distance_km} km × CCD {floor.CCD} + CC {floor.CC}. "
            "Não é previsão de mercado.",
            items=[floor.model_dump(mode="json")],
            links=[],
            examples=[],
        )
    if "frete" in message and any(
        term in message
        for term in (
            "previst",
            "previsao",
            "estimativ",
            "estimad",
            "projecao",
            "quanto custa",
        )
    ):
        if carrier:
            return denied("MARKET_ESTIMATE_GUIDANCE")
        from app.services.chat_market import market_answer

        estimate = market_answer(message)
        if estimate:
            return estimate
        return dict(
            intent="MARKET_ESTIMATE_GUIDANCE",
            answer="A análise disponível estima preços pesquisados mensalmente "
            "pela CONAB para rotas com cobertura. Não é previsão operacional "
            "validada de uma viagem. Abra a análise de fretes e selecione "
            "origem, destino e competência entre as opções disponíveis. "
            "Sem esses dados e a verificação de cobertura, nenhum valor é calculado. "
            "O piso ANTT é uma referência regulatória separada.",
            items=[],
            links=[
                {
                    "label": "Abrir análise de fretes",
                    "to": "/app/intelligence/predictions",
                }
            ],
            examples=[],
        )
    if "transportadora" in message and ("rota" in message or "atend" in message):
        if carrier:
            return denied("CARRIER_PROSPECTING")
        if not payload.origin or not payload.destination:
            return dict(
                intent="CARRIER_PROSPECTING",
                answer="Informe origem e destino "
                "na prospecção para consultar o histórico autorizado da sua filial.",
                items=[],
                links=[
                    {
                        "label": "Prospectar transportadoras",
                        "to": "/app/intelligence/prospecting",
                    }
                ],
                examples=[],
            )
        result = prospecting.prospect(
            db,
            profile,
            ProspectFilters(
                **scope, origin=payload.origin, destination=payload.destination
            ),
        )
        intent, label = "CARRIER_PROSPECTING", "transportadoras no histórico filtrado"
    elif "pendencia" in message:
        intent, label = "ISSUE_STATUS", "pendências"
        result = issues.listing(
            db,
            profile,
            IssueFilters(
                **scope,
                status="OPEN",
                severity="CRITICAL" if "critic" in message else None,
            ),
        )
    elif "fatura" in message or re.search(r"fat-\d{4}-\d+", message):
        intent, label = "INVOICE_STATUS", "faturas"
        number = re.search(r"fat-\d{4}-\d+", message)
        if not number and VALUE_QUESTION.search(message):
            return invoice_totals(db, profile, scope, message, carrier)
        result = invoices.listing(
            db,
            profile,
            InvoiceFilters(
                **scope,
                q=number[0].upper() if number else "",
                status=None
                if number
                else "DIVERGENT"
                if "divergen" in message
                else "APPROVED_FOR_PAYMENT"
                if "aprovad" in message and "pagamento" in message
                else "UNDER_AUDIT"
                if (
                    ("aguard" in message and "aprov" in message)
                    or "em auditoria" in message
                    or "sob auditoria" in message
                )
                else "SUBMITTED"
                if "aguard" in message
                else None,
            ),
        )
        if number and any(
            word in message for word in ("por que", "porque", "explique", "motivo")
        ):
            exact = next(
                (
                    row
                    for row in result["items"]
                    if row["invoice_number"] == number[0].upper()
                ),
                None,
            )
            if exact is not None:
                from app.services.chat_invoice import explain_invoice

                return explain_invoice(db, profile, exact)
    elif "ct-e" in message or "ctes" in message or "ct-es" in message:
        intent, label = "CTE_STATUS", "CT-es"
        cte_scope = dict(scope)
        if carrier:
            cte_scope["carrier_company_id"] = cte_scope.pop("company_id")
        result = ctes.listing(
            db,
            profile,
            CteFilters(
                **cte_scope, has_divergence=True if "divergen" in message else None
            ),
        )
    elif "contrato" in message:
        intent, label = "CONTRACT_STATUS", "contratos"
        contract_scope = dict(scope)
        if carrier:
            contract_scope["carrier_company_id"] = contract_scope.pop("company_id")
        result = contracts.listing(
            db,
            profile,
            ContractFilters(
                **contract_scope, status="ACTIVE" if "ativ" in message else None
            ),
        )
    elif "auditoria" in message:
        if carrier:
            return denied("AUDIT_STATUS")
        intent, label = "AUDIT_STATUS", "auditorias"
        result = audits.listing(
            db,
            profile,
            AuditFilters(
                **scope, status="DIVERGENT" if "divergen" in message else None
            ),
        )
    elif "proposta" in message or "oferta" in message:
        from sqlalchemy import func, select

        from app.models.quotation import Bid, Demand, Proposal
        from app.repositories.quotation import demand_query

        if carrier:
            intent, label = "PROPOSAL_STATUS", "propostas próprias"
            result = listing(
                db,
                members,
                ListFilters(
                    **scope,
                    status="SELECTED"
                    if "selecion" in message or "venced" in message
                    else None,
                ),
                "proposals",
            )
        else:
            # In the shipper vocabulary, an offer is a carrier proposal. Keep
            # the result aligned with the dashboard's received_proposals KPI.
            visible_demands = (
                demand_query(members)
                .where(
                    Demand.company_id == payload.company_id,
                    Demand.branch_id == payload.branch_id,
                )
                .with_only_columns(Demand.id)
            )
            query = (
                select(Proposal)
                .join(Bid, Bid.id == Proposal.bid_id)
                .where(Bid.demand_id.in_(visible_demands))
            )
            if "selecion" in message or "venced" in message:
                query = query.where(Proposal.status == "SELECTED")
            total = db.scalar(select(func.count()).select_from(query.subquery()))
            rows = db.scalars(
                query.order_by(Proposal.created_at.desc(), Proposal.id).limit(10)
            ).all()
            from app.services.quotation_views import proposal_view

            result = {
                "total": total,
                "items": [proposal_view(db, row) for row in rows],
            }
            intent, label = "PROPOSAL_STATUS", "propostas recebidas"
    elif "demanda" in message:
        if carrier:
            return denied("DEMAND_STATUS")
        if "andamento" in message:
            return dict(
                intent="DEMAND_STATUS",
                answer="Informe o estado das demandas que deseja consultar: "
                "rascunho, em cotação ou em decisão. A expressão 'em andamento' "
                "não identifica um estado único; nenhum registro foi listado. "
                "Na tela de Demandas e Bids, selecione o filtro correspondente.",
                items=[],
                links=[{"label": "Demandas e Bids", "to": "/app/demands"}],
                examples=["Quantas demandas estão abertas?"],
            )
        from sqlalchemy import func, select

        from app.models.quotation import Demand
        from app.repositories.quotation import demand_query, demand_status
        from app.services.quotation_pages import demand_page_views

        intent, label = "DEMAND_STATUS", "demandas"
        query = demand_query(members).where(
            Demand.company_id == payload.company_id,
            Demand.branch_id == payload.branch_id,
        )
        effective_status = demand_status()
        if "abert" in message:
            # Match the dashboard KPI: drafts and active quotations are both
            # open demands. The old QUOTATION-only filter omitted drafts.
            query = query.where(effective_status.in_(["DRAFT", "QUOTATION"]))
        elif "rascunho" in message:
            query = query.where(effective_status == "DRAFT")
        elif "cotacao" in message:
            query = query.where(effective_status == "QUOTATION")
        total = db.scalar(select(func.count()).select_from(query.subquery()))
        rows = db.scalars(
            query.order_by(Demand.created_at.desc(), Demand.id).limit(10)
        ).all()
        result = {"total": total, "items": demand_page_views(db, rows)}
    elif "bid" in message or "oportunidade" in message:
        intent, label = "BID_STATUS", "Bids"
        from sqlalchemy import select

        from app.models.quotation import Bid, Demand
        from app.repositories.quotation import (
            bid_status,
            demand_query,
            opportunity_query,
        )

        if carrier:
            query = opportunity_query(members)
        else:
            visible = (
                demand_query(members)
                .where(
                    Demand.company_id == payload.company_id,
                    Demand.branch_id == payload.branch_id,
                )
                .with_only_columns(Demand.id)
            )
            query = select(Bid).where(Bid.demand_id.in_(visible))
        query = query.where(bid_status() == "OPEN")
        if "semana" in message:
            now = datetime.now(ZoneInfo("America/Sao_Paulo"))
            end = (now + timedelta(days=7 - now.weekday())).replace(
                hour=0, minute=0, second=0, microsecond=0
            )
            query = query.where(Bid.deadline >= now, Bid.deadline < end)
        rows = db.scalars(query.order_by(Bid.deadline)).all()
        result = {
            "total": len(rows),
            "items": [
                {
                    "id": str(r.id),
                    "status": r.status,
                    "deadline": r.deadline.isoformat(),
                }
                for r in rows[:10]
            ],
        }
    elif "resumo" in message or "dashboard" in message:
        from app.services.dashboard import operational_summary

        totals = operational_summary(db, profile, payload.company_id, payload.branch_id)
        metric_names = {
            "open_demands": "Demandas abertas",
            "active_bids": "Bids ativos",
            "received_proposals": "Propostas recebidas",
            "opportunities": "Oportunidades abertas",
            "proposals": "Propostas enviadas",
            "selected_proposals": "Propostas selecionadas",
            "active_contracts": "Contratos ativos",
            "ctes": "CT-es",
            "divergent_ctes": "CT-es com divergência",
            "invoices_pending_audit": "Faturas enviadas ou em auditoria",
            "divergent_invoices": "Faturas divergentes",
            "open_issues": "Pendências abertas ou em tratamento",
            "critical_issues": "Pendências críticas",
            "sent_invoices": "Cobranças enviadas",
        }
        items = [
            {"metric": metric_names[key], "value": value}
            for key, value in totals.items()
            if key in metric_names
        ]
        if "value_in_divergent_invoices" in totals:
            value = Decimal(str(totals["value_in_divergent_invoices"]))
            items.append(
                {
                    "metric": "Valor total das faturas divergentes (não é a diferença)",
                    "value": (
                        f"R$ {value:,.2f}".replace(",", "_")
                        .replace(".", ",")
                        .replace("_", ".")
                    ),
                }
            )
        return dict(
            intent="DASHBOARD_SUMMARY",
            answer=(
                "Resumo atual calculado pela API do PROA no contexto autorizado. "
                "São totais atuais, sem filtro por período."
            ),
            items=items,
            links=[
                {"label": "Abrir visão geral", "to": "/carrier" if carrier else "/app"}
            ],
            examples=[],
            source="PROA",
        )
    if result is None:
        return dict(
            intent="UNKNOWN",
            answer="Não consegui identificar a consulta.",
            items=[],
            links=[],
            examples=EXAMPLES,
        )
    # Domain DTOs are already authorized; expose only a small safe summary.
    keys = {
        "id",
        "code",
        "contract_number",
        "invoice_number",
        "number",
        "status",
        "title",
        "deadline",
        "carrier_name",
        "proposal_count",
        "contract_count",
        "explanation",
    }
    items = [{k: v for k, v in row.items() if k in keys} for row in result["items"]]
    if intent == "INVOICE_STATUS":
        for item, row in zip(items, result["items"], strict=True):
            item["total_value"] = money(row["total_value"])
            due = str(row["due_date"])[:10]
            item["due_date"] = f"{due[8:10]}/{due[5:7]}/{due[:4]}"
    return dict(
        intent=intent,
        answer=f"Encontrei {result['total']} {label} no contexto "
        "autorizado. Exibindo até 10 registros.",
        items=items,
        links=[],
        examples=[],
    )


VALUE_QUESTION = re.compile(
    r"\b(valor|valores|quanto|total|soma|montante|em aberto|a pagar|a receber)\b"
)
INVOICE_STATUS_LABELS = {
    "SUBMITTED": "Enviadas",
    "UNDER_AUDIT": "Em auditoria",
    "DIVERGENT": "Com divergência",
    "APPROVED_FOR_PAYMENT": "Aprovadas para pagamento",
}


def money(value):
    text = f"{Decimal(str(value)):,.2f}"
    return "R$ " + text.replace(",", "_").replace(".", ",").replace("_", ".")


def invoice_totals(db, profile, scope, message, carrier):
    """Sum of invoiced values, computed in the database over every match."""
    statuses = (
        ("DIVERGENT",)
        if "divergen" in message
        else ("APPROVED_FOR_PAYMENT",)
        if "aprovad" in message
        else ("UNDER_AUDIT",)
        if "auditoria" in message
        else invoices.OPEN_STATUSES
    )
    totals = invoices.totals_by_status(db, profile, InvoiceFilters(**scope), statuses)
    count = sum(c for c, _ in totals.values())
    value = sum((v for _, v in totals.values()), Decimal("0"))
    scope_label = (
        "em aberto (enviadas, em auditoria, com divergência ou aprovadas e ainda "
        "não pagas; rascunhos, pagas e canceladas não entram)"
        if statuses == invoices.OPEN_STATUSES
        else INVOICE_STATUS_LABELS[statuses[0]].lower()
    )
    answer = (
        f"{money(value)} em {count} fatura(s) {scope_label}. "
        "É o valor cobrado nas faturas, não a diferença apontada pela auditoria."
        if count
        else f"Nenhuma fatura {scope_label} no contexto autorizado."
    )
    return dict(
        intent="INVOICE_TOTALS",
        answer=answer,
        items=[
            {
                "metric": f"{INVOICE_STATUS_LABELS[status]} ({totals[status][0]})",
                "value": money(totals[status][1]),
            }
            for status in statuses
            if status in totals
        ],
        links=[
            {
                "label": "Abrir faturamento" if carrier else "Abrir faturas",
                "to": "/carrier/invoices" if carrier else "/app/invoices",
            }
        ],
        examples=["Tenho faturas com divergência?"],
    )


def denied(intent):
    return dict(
        intent=intent,
        answer="Seu perfil não tem acesso a essa consulta.",
        items=[],
        links=[],
        examples=[],
    )
