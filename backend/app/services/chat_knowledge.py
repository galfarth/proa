"""Static product knowledge for the optional AI guidance.

Everything here is public product documentation: modules, navigation and
concepts. No record, tenant, company name or operational value is ever part of
it, so the rule "Groq receives only the message" still holds.
"""

import re
import unicodedata

from app.models.user_profile import ProfileType

SHARED = (
    "Conhecimento do produto PROA (documentação pública, não são dados do "
    "usuário): fluxo central Demanda → Bid → Propostas → Contratação → CT-es → "
    "Fatura → Auditoria → Pendência. O usuário escolhe empresa e filial na "
    "barra superior; cada perfil vê somente os próprios dados. "
    "Piso Mínimo ANTT é referência regulatória (Resolução ANTT, por eixos e "
    "tipo de carga) e não é preço de mercado; a estimativa de mercado vem de "
    "modelo treinado com a pesquisa mensal de fretes da CONAB (R$/t por rota) "
    "e só existe para rotas cobertas; são conceitos diferentes que podem ser "
    "comparados. CT-e é o documento fiscal de transporte; uma fatura pode "
    "reunir vários CT-es. A auditoria confere fatura, CT-es e contrato "
    "(rota, valor, volume, duplicidade) e gera pendência quando há "
    "divergência; resolver a pendência não altera documentos automaticamente "
    "e pede nova auditoria após a correção. Tipos de veículo têm categoria "
    "(leve, rígido, cavalo mecânico, combinação) e quantidade de eixos."
)

SHIPPER = (
    " Perfil do usuário: EMBARCADOR. Menus: Dashboard; Operação → Demandas e "
    "Bids, Contratos, CT-es; Financeiro → Faturas, Auditorias, Pendências; "
    "Cadastros → Clientes e fornecedores, Armazéns (com CNPJ), Locais, "
    "Produtos (embalagens compatíveis e densidade opcional), Embalagens, "
    "Unidades, Tipos de veículo, Rotas, Transportadoras; Inteligência → "
    "Análise preditiva (estimativas por rota e histórico/backtesting), Piso "
    "Mínimo ANTT, Prospecção de transportadoras, Chatbot PROA. "
    "Como fazer: botão 'Nova demanda' (Dashboard, barra superior ou Demandas "
    "e Bids) abre o assistente em etapas; campos obrigatórios vazios ficam "
    "destacados e listados antes de avançar. Ao publicar, a demanda vira Bid "
    "e as transportadoras convidadas enviam propostas. Em 'Demandas e Bids' "
    "compare as propostas e use 'Selecionar' (a seleção exige "
    "justificativa); a seleção gera o contrato. Em Contratos, 'Ativar "
    "contrato' coloca o contrato em vigor. Faturas chegam da transportadora; "
    "no detalhe da fatura use 'Iniciar auditoria'. Divergências aparecem em "
    "Auditorias e viram Pendências, onde se assume, comenta, resolve ou "
    "reexecuta a auditoria. Prospecção sugere transportadoras que já "
    "atenderam uma rota."
)

CARRIER = (
    " Perfil do usuário: TRANSPORTADORA. Menus: Dashboard; Comercial → "
    "Oportunidades, Minhas propostas; Operação → Contratos, Documentos; "
    "Financeiro → Faturamento, Pendências; Empresa. A transportadora não cria "
    "demandas nem Bids e não vê dados internos do embarcador além do que o Bid "
    "compartilha. Como fazer: em Oportunidades, abra o Bid e envie a proposta "
    "(valor, tipo de veículo, viagens, disponibilidade e validade) pelo botão "
    "'Enviar proposta'; acompanhe o resultado em Minhas propostas. "
    "Quando selecionada, o contrato aparece em Contratos. Em Documentos, use "
    "'Importar XML' para enviar CT-es emitidos fora do PROA. Em Faturamento, "
    "reúna CT-es elegíveis do contrato e envie a cobrança ao embarcador, que "
    "audita. Em Pendências, responda às divergências apontadas. Em Empresa, "
    "mantenha os dados cadastrais e a frota. Nunca oriente a transportadora a "
    "usar menus do embarcador (Demandas e Bids, Auditorias, Cadastros, "
    "Inteligência)."
)

GUIDANCE = (
    " Ao orientar: diga em qual menu clicar e os passos, em no máximo 6 linhas "
    "ou uma lista curta; use os nomes exatos dos menus e botões acima; se não "
    "souber, diga que não sabe em vez de inventar uma tela."
)

# Allowlisted navigation offered as buttons after a general answer.
NAVIGATION = {
    ProfileType.SHIPPER: [
        (
            "Demandas e Bids",
            "/app/demands",
            r"demandas? e bids?|nova demanda|demanda|\bbids?\b",
        ),
        ("Contratos", "/app/contracts", r"contratos?"),
        ("CT-es", "/app/ctes", r"\bct-?es?\b"),
        ("Faturas", "/app/invoices", r"faturas?"),
        ("Auditorias", "/app/audits", r"auditorias?"),
        ("Pendências", "/app/issues", r"pendencias?"),
        (
            "Análise preditiva",
            "/app/intelligence/predictions",
            r"analise preditiva|estimativa de mercado|backtesting",
        ),
        ("Piso Mínimo ANTT", "/app/intelligence/antt", r"piso (minimo )?antt|\bantt\b"),
        ("Prospecção", "/app/intelligence/prospecting", r"prospeccao"),
        ("Armazéns", "/app/master-data/warehouses", r"armazens?"),
        ("Produtos", "/app/master-data/products", r"produtos?"),
        ("Tipos de veículo", "/app/master-data/vehicle-types", r"tipos? de veiculo"),
        (
            "Transportadoras",
            "/app/master-data/carriers",
            r"cadastros? de transportadoras?|cadastros? (→|>) transportadoras",
        ),
    ],
    ProfileType.CARRIER: [
        ("Oportunidades", "/carrier/opportunities", r"oportunidades?"),
        ("Minhas propostas", "/carrier/proposals", r"minhas propostas|propostas?"),
        ("Contratos", "/carrier/contracts", r"contratos?"),
        ("Documentos", "/carrier/documents", r"documentos|importar xml|\bct-?es?\b"),
        ("Faturamento", "/carrier/invoices", r"faturamento|faturas?|cobranca"),
        ("Pendências", "/carrier/issues", r"pendencias?"),
        ("Empresa", "/carrier/company", r"\bempresa\b|frota"),
    ],
}


def plain(text: str) -> str:
    folded = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in folded if unicodedata.category(c) != "Mn")


def instructions(base: str, profile_type: ProfileType | None) -> str:
    profile = {ProfileType.SHIPPER: SHIPPER, ProfileType.CARRIER: CARRIER}
    return base + " " + SHARED + profile.get(profile_type, "") + GUIDANCE


def links(profile_type: ProfileType | None, *texts: str, limit: int = 3) -> list:
    text = plain(" ".join(texts))
    found = []
    for label, to, pattern in NAVIGATION.get(profile_type, []):
        match = re.search(pattern, text)
        if match:
            found.append((match.start(), label, to))
    return [{"label": label, "to": to} for _, label, to in sorted(found)[:limit]]
