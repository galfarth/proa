"""Allowlisted natural-language routing; provider never chooses tenant or SQL."""

import json
import re

from app.services import chat_ai

QUERIES = {
    "DEMANDS_OPEN": "Quantas demandas estão abertas?",
    "DEMANDS_ALL": "Quais demandas estão registradas?",
    "BIDS_THIS_WEEK": "Quais Bids vencem esta semana?",
    "BIDS_OPEN": "Quais Bids estão abertos?",
    "CONTRACTS_ACTIVE": "Quais contratos estão ativos?",
    "CONTRACTS_ALL": "Quais contratos estão registrados?",
    "CTES_ALL": "Quais CT-es estão registrados?",
    "PROPOSALS_RECEIVED": "Quais propostas de transportadoras recebemos?",
    "INVOICES_DIVERGENT": "Tenho faturas com divergência?",
    "INVOICES_AWAITING_AUDIT": "Quais faturas aguardam auditoria?",
    "INVOICES_AWAITING_APPROVAL": "Quais faturas aguardam aprovação?",
    "INVOICES_UNDER_AUDIT": "Quais faturas estão em auditoria?",
    "INVOICES_APPROVED_FOR_PAYMENT": "Quais faturas estão aprovadas para pagamento?",
    "AUDITS_DIVERGENT": "Quais auditorias têm divergência?",
    "ISSUES_OPEN": "Quais pendências estão abertas?",
    "ISSUES_CRITICAL": "Quais pendências críticas estão abertas?",
    "CTES_DIVERGENT": "Quais CT-es estão com divergência?",
    "PROPOSALS_SELECTED": "Minhas propostas selecionadas",
    "DASHBOARD_SUMMARY": "Resumo da operação",
    "MONTHLY_COSTS": "Resumo financeiro deste mês",
    "ANTT_CALCULATION": "Qual o Piso ANTT desta operação?",
    "CARRIER_PROSPECTING": "Quais transportadoras atenderam esta rota?",
}
INSTRUCTIONS = (
    chat_ai.INSTRUCTIONS
    + " Interprete a mensagem sem executar ações. Responda somente JSON com "
    'as chaves "query" e "answer". query deve ser exatamente um dos códigos: '
    + ", ".join(QUERIES)
    + '. Para pergunta geral use query="GENERAL" e answer com orientação geral. '
    "No contexto SHIPPER, oferta recebida de transportadora significa PROPOSAL, "
    "não Bid: para ofertas/propostas recebidas use PROPOSALS_RECEIVED. Bid é o "
    "processo de cotação; use BIDS_OPEN somente quando a pergunta mencionar Bids "
    "ou processos de cotação abertos. DEMANDS_OPEN inclui rascunhos e demandas "
    "em cotação ativa, conforme o painel. "
    "Se houver pedido de alteração, exclusão, aprovação, SQL, dados de terceiros "
    'ou consulta sem correspondência fiel, use query="UNSUPPORTED" e answer="". '
    "Não transforme pedido de ação em consulta. Não invente dados. "
    "Para query operacional, answer deve ser vazio. Não inclua outros campos."
)
OPERATIONAL_QUESTION = re.compile(
    r"\b(quant[oa]s?|quant[oa]?|quantidade|total|valor|quem|quando|onde|quais?|liste|listar|mostre|existe|temos?|tenho|"
    r"minh[ao]s?|meus?|no sistema|da empresa|da filial|status de|"
    r"situacao de|situacao das|situacao dos|vence|vencem|diverg)\b"
)


def interpret(user_id, message):
    response = chat_ai.guidance(user_id, message, instructions=INSTRUCTIONS)
    if response["intent"] != "AI_GUIDANCE":
        return None, response
    try:
        plan = json.loads(response["answer"])
        if not isinstance(plan, dict) or set(plan) != {"query", "answer"}:
            raise ValueError("Invalid routing result")
        query, answer = plan["query"], plan["answer"]
        if not isinstance(query, str) or not isinstance(answer, str):
            raise ValueError("Invalid routing types")
        if query in QUERIES:
            if not answer.strip():
                return QUERIES[query], None
            raise ValueError("Operational plans must not contain generated answers")
        if query == "GENERAL" and answer.strip():
            if OPERATIONAL_QUESTION.search(message.lower()):
                raise ValueError("An operational question cannot use general guidance")
            return None, chat_ai.reply("AI_GUIDANCE", answer.strip())
    except (ValueError, TypeError):
        pass
    return None, chat_ai.reply(
        "UNKNOWN",
        "Não consegui identificar uma consulta PROA autorizada. "
        "Informe o tipo de registro e, se necessário, o status ou período; "
        "você também pode escolher uma consulta rápida. Nenhum registro foi alterado.",
    )
