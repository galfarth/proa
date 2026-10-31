"""Allowlisted natural-language routing; provider never chooses tenant or SQL."""

import json

from app.services import chat_ai

QUERIES = {
    "DEMANDS_OPEN": "Quantas demandas estão abertas?",
    "BIDS_THIS_WEEK": "Quais Bids vencem esta semana?",
    "CONTRACTS_ACTIVE": "Quais contratos estão ativos?",
    "INVOICES_DIVERGENT": "Tenho faturas com divergência?",
    "INVOICES_AWAITING_AUDIT": "Quais faturas aguardam auditoria?",
    "INVOICES_AWAITING_APPROVAL": "Quais faturas aguardam aprovação?",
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
    "Se houver pedido de alteração, exclusão, aprovação, SQL, dados de terceiros "
    'ou consulta sem correspondência fiel, use query="UNSUPPORTED" e answer="". '
    "Não transforme pedido de ação em consulta. Não invente dados. "
    "Para query operacional, answer deve ser vazio. Não inclua outros campos."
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
            return QUERIES[query], None
        if query == "GENERAL" and answer.strip():
            return None, chat_ai.reply("AI_GUIDANCE", answer.strip())
    except (ValueError, TypeError):
        pass
    return None, chat_ai.reply(
        "UNKNOWN",
        "Não consegui identificar uma consulta autorizada. "
        "Use as consultas rápidas; nenhuma alteração foi executada.",
    )
