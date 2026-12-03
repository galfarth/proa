"""Deterministic intents, no arbitrary SQL or model-generated authorization."""

import re
import unicodedata
from datetime import datetime
from zoneinfo import ZoneInfo

from app.models.user_profile import ProfileType
from app.schemas.invoice import InvoiceFilters
from app.schemas.prospecting import ProspectFilters
from app.services import chat_knowledge, chat_records, invoices, prospecting
from app.services.antt import calculate_stored
from app.services.chat_parser import Question, parse
from app.services.chat_records import money
from app.services.chat_routing import is_how_to
from app.services.master_data import scoped_members

EXAMPLES = [
    "Quantos contratos abrimos hoje?",
    "Qual o valor das faturas em aberto?",
    "Quais pendências críticas estão abertas?",
]


def normalize(text):
    return "".join(
        c
        for c in unicodedata.normalize("NFD", text.lower())
        if not unicodedata.combining(c)
    )


def respond(db, profile, payload, plan=None):
    members = scoped_members(db, profile, payload.company_id, payload.branch_id)
    message = normalize(payload.message)
    carrier = profile.profile_type == ProfileType.CARRIER
    scope = dict(
        company_id=payload.company_id, branch_id=payload.branch_id, page_size=10
    )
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
    if plan:
        return records(db, profile, members, payload, Question(plan))
    question = parse(payload.message, chat_records.today())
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

        return dict(
            intent="FINANCIAL_SUMMARY",
            answer="Neste mês, no contexto ativo: "
            f"{money(current['contracted_freight'])} "
            f"em fretes contratados e {money(current['invoiced_value'])} faturados. "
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
    if (
        question is None
        and "transportadora" in message
        and ("rota" in message or "atend" in message)
    ):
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
        keys = ("carrier_name", "proposal_count", "contract_count", "explanation")
        return dict(
            intent="CARRIER_PROSPECTING",
            answer=f"{result['total']} transportadora(s) no histórico desta rota.",
            items=[
                {key: row[key] for key in keys if key in row} for row in result["items"]
            ],
            links=[],
            examples=[],
        )
    if question is None and ("resumo" in message or "dashboard" in message):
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
            items.append(
                {
                    "metric": "Valor total das faturas divergentes (não é a diferença)",
                    "value": money(totals["value_in_divergent_invoices"]),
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
    if is_how_to(payload.message):
        return dict(
            intent="UNKNOWN",
            answer="Essa é uma dúvida de uso do PROA. A IA pode explicar o passo a "
            "passo; ela recebe só o texto da pergunta.",
            items=[],
            links=chat_knowledge.links(profile.profile_type, payload.message),
            examples=[],
        )
    if payload.context:
        # "E ontem?" continues the previous answer.
        question = parse(payload.message, chat_records.today(), payload.context)
    if question is None:
        return dict(
            intent="UNKNOWN",
            answer="Não entendi o que você quer consultar. Diga o assunto (contratos, "
            "faturas, propostas, CT-es, pendências…) e, se quiser, o período ou a "
            "situação.",
            items=[],
            links=[],
            examples=EXAMPLES,
        )
    if (
        question.plan.code
        and question.plan.entity == "INVOICE"
        and any(word in message for word in ("por que", "porque", "explique", "motivo"))
    ):
        found = invoices.listing(
            db, profile, InvoiceFilters(**scope, q=question.plan.code)
        )["items"]
        for row in found:
            if row["invoice_number"] == question.plan.code:
                from app.services.chat_invoice import explain_invoice

                return explain_invoice(db, profile, row)
    if question.plan.entity == "DEMAND" and not carrier and "andamento" in message:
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
    return records(db, profile, members, payload, question)


def records(db, profile, members, payload, question):
    carrier = profile.profile_type == ProfileType.CARRIER
    if carrier and question.plan.entity in {"DEMAND", "AUDIT"}:
        return denied(f"{question.plan.entity}_STATUS")
    scope = (payload.company_id, payload.branch_id)
    return chat_records.answer(db, profile, members, scope, question)


def denied(intent):
    return dict(
        intent=intent,
        answer="Seu perfil não tem acesso a essa consulta.",
        items=[],
        links=[],
        examples=[],
    )
