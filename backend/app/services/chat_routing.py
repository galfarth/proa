"""Allowlisted natural-language routing; provider never chooses tenant or SQL."""

import json
import re
from datetime import datetime
from zoneinfo import ZoneInfo

from app.schemas.chat import ChatPlan
from app.services import chat_ai, chat_knowledge
from app.services.chat_parser import STATUSES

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
    "INVOICES_OPEN_VALUE": "Qual o valor das faturas em aberto?",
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
    + ". Para dúvida de uso do PROA (onde clicar, como fazer, o que significa), "
    'conceito de logística ou pergunta geral use query="GENERAL" e answer com a '
    "orientação em texto simples (listas com '- ' permitidas, sem markdown de "
    'títulos ou tabelas). Pergunta de como fazer uma ação ("como aprovo uma '
    'fatura?") é GENERAL com os passos; pedido para executar a ação é '
    "UNSUPPORTED. Se a mensagem pedir os registros do usuário e nenhum código "
    "corresponder, use UNSUPPORTED; nunca responda com números inventados. "
    "No contexto SHIPPER, oferta recebida de transportadora significa PROPOSAL, "
    "não Bid: para ofertas/propostas recebidas use PROPOSALS_RECEIVED. Bid é o "
    "processo de cotação; use BIDS_OPEN somente quando a pergunta mencionar Bids "
    "ou processos de cotação abertos. DEMANDS_OPEN inclui rascunhos e demandas "
    "em cotação ativa, conforme o painel. "
    "Se houver pedido de alteração, exclusão, aprovação, SQL, dados de terceiros "
    'ou consulta sem correspondência fiel, use query="UNSUPPORTED" e answer="". '
    "Não transforme pedido de ação em consulta. Não invente dados. "
    "Para query operacional, answer deve ser vazio. Não inclua outros campos. "
    "Exceção: quando a pergunta pedir registros com recorte que nenhum código "
    "cobre (período, situação, soma, média, maior, menor, agrupamento, nome de "
    'empresa, cidade ou produto), use query="RECORDS", answer="" e a chave extra '
    '"plan", um objeto só com as chaves necessárias: entity (DEMAND, BID, '
    "PROPOSAL, CONTRACT, CTE, INVOICE, AUDIT, ISSUE; obrigatória), operation "
    "(LIST, COUNT, SUM, AVERAGE, HIGHEST, LOWEST, LATEST, GROUP), measure (VALUE, "
    "VOLUME), group_by (PARTY, STATUS, ROUTE, PRODUCT), status, date_field "
    "(CREATED, DUE para vencimento ou prazo), date_from e date_to (AAAA-MM-DD) e "
    "text (lista de palavras de nomes citados, minúsculas e sem acento). "
    "Situações: "
    + "; ".join(
        f"{entity}: {', '.join(code for code, _ in options)}"
        for entity, options in STATUSES.items()
    )
    + "."
)
# A general answer is refused when the message asks for the user's own records
# ("quantas faturas tenho", "liste meus contratos"), unless it is clearly a
# how-to or concept question ("onde cadastro um armazém?", "o que é CT-e?").
DATA_REQUEST = re.compile(
    r"\b(quant[oa]s?|quantidade|total|liste|listar|lista|mostre|mostrar|"
    r"tenho|temos|existem?|ha (alguma?|algum)|minh[ao]s?|meus?|nossos?|nossas?|"
    r"no sistema|da empresa|da filial|status (de|da|do|das|dos)|"
    r"situacao (de|da|do|das|dos)|vence|vencem|vencid[oa]s?|abert[oa]s|"
    r"ativ[oa]s|pendentes|recebemos|recebi)\b"
)
HOW_TO = re.compile(
    r"\b(onde|o que (e|sao|significa)|qual (e )?a diferenca|para que serve|"
    r"passo a passo|preciso fazer|"
    r"como (eu |se |posso |devo |faco|fazer|funciona|calcul|cri|cadastr|abr|"
    r"envi|registr|import|lanc|aprov|selecion|public|ativ|audit|resolv|us))"
)


def is_how_to(message: str) -> bool:
    """A usage or concept question, phrased without asking for records."""
    text = chat_knowledge.plain(message)
    return bool(HOW_TO.search(text)) and not DATA_REQUEST.search(text)


def is_data_request(message: str) -> bool:
    text = chat_knowledge.plain(message)
    return bool(DATA_REQUEST.search(text)) and not HOW_TO.search(text)


def interpret(user_id, message, profile_type=None):
    """A known question, a validated ChatPlan, or the reply that replaces them."""
    today = datetime.now(ZoneInfo("America/Sao_Paulo")).date()
    response = chat_ai.guidance(
        user_id,
        message,
        instructions=chat_knowledge.instructions(INSTRUCTIONS, profile_type)
        + f" Hoje é {today.isoformat()}.",
    )
    if response["intent"] != "AI_GUIDANCE":
        return None, response
    try:
        # Tolerate a ```json fence around the object; nothing else is parsed.
        raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", response["answer"].strip())
        plan = json.loads(raw)
        if isinstance(plan, dict) and plan.get("query") == "RECORDS":
            if set(plan) != {"query", "answer", "plan"} or plan["answer"]:
                raise ValueError("Invalid records plan")
            # Unknown keys, tenants or values are rejected by the schema.
            return ChatPlan.model_validate(plan["plan"]), None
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
            if is_data_request(message):
                raise ValueError("An operational question cannot use general guidance")
            result = chat_ai.reply("AI_GUIDANCE", answer.strip())
            result["links"] = chat_knowledge.links(profile_type, answer)
            return None, result
    except (ValueError, TypeError):
        pass
    result = chat_ai.reply(
        "UNKNOWN",
        "Não consegui responder com segurança. Para dados da operação, diga o "
        "tipo de registro e o status (por exemplo, “faturas com divergência”); "
        "para dúvidas de uso, pergunte “como” ou “onde” fazer. Nenhum registro "
        "foi alterado.",
    )
    result["links"] = chat_knowledge.links(profile_type, message)
    return None, result
