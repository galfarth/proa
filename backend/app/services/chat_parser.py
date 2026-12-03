"""Reads a question in Portuguese into a ChatPlan. Pure text, no database.

Each recognized expression is removed from the text as it is understood. What is
left over are candidates for names (a carrier, a city, a product), which only
the database can confirm.
"""

import re
from calendar import monthrange
from dataclasses import dataclass, field
from datetime import date, timedelta

from app.schemas.chat import ChatPlan
from app.services.chat_knowledge import plain

ENTITIES = {
    "ISSUE": r"pendencias?",
    "INVOICE": r"faturas?|cobrancas?",
    "CTE": r"ct-?es?|conhecimentos? de transporte",
    "CONTRACT": r"contratos?|contratac(?:ao|oes)",
    "AUDIT": r"auditorias?",
    "PROPOSAL": r"propostas?|ofertas?",
    "DEMAND": r"demandas?",
    "BID": r"bids?|oportunidades?|cotac(?:ao|oes)",
}
# Verbs that name the record by themselves ("quanto faturamos este mês?").
VERBS = {
    "INVOICE": r"faturamos|faturei|faturad[oa]s?|cobramos|gastamos|gastei|pagamos",
    "CONTRACT": r"contratamos|contratei|contratad[oa]s?",
    "CTE": r"transportamos|transportei|transportad[oa]s?",
}
CODES = {
    "FAT": "INVOICE",
    "CTR": "CONTRACT",
    "DEM": "DEMAND",
    "BID": "BID",
    "PROP": "PROPOSAL",
    "AUD": "AUDIT",
    "PEN": "ISSUE",
}

# Ordered: the first expression found decides the status.
STATUSES = {
    "DEMAND": [
        ("OPEN", r"abert[oa]s?|ativ[oa]s?"),
        ("DRAFT", r"(?:em )?rascunhos?"),
        ("QUOTATION", r"em cotacao"),
        ("DECISION", r"em decisao|encerrad[oa]s?"),
    ],
    "BID": [
        ("OPEN", r"abert[oa]s?|ativ[oa]s?"),
        ("UNDER_REVIEW", r"em analise|encerrad[oa]s?"),
        ("AWARDED", r"selecionad[oa]s?|contratad[oa]s?"),
        ("CANCELLED", r"cancelad[oa]s?"),
        ("DRAFT", r"(?:em )?rascunhos?"),
    ],
    "PROPOSAL": [
        ("NOT_SELECTED", r"nao selecionad[oa]s?|recusad[oa]s?|perdid[oa]s?|perdemos"),
        (
            "SELECTED",
            r"selecionad[oa]s?|vencedor[ae]?s?|aceit[oa]s?|ganh[oa]s?|ganhamos",
        ),
        ("EXPIRED", r"expirad[oa]s?|vencid[oa]s?"),
        ("WITHDRAWN", r"retirad[oa]s?"),
        ("SUBMITTED", r"em analise|pendentes?|aguardando(?: \w+)?"),
    ],
    "CONTRACT": [
        ("ACTIVE", r"ativ[oa]s?|vigentes?|em vigor|em andamento|em aberto|abert[oa]s?"),
        ("COMPLETED", r"concluid[oa]s?|finalizad[oa]s?|encerrad[oa]s?"),
        ("EXPIRED", r"expirad[oa]s?|vencid[oa]s?"),
        ("CANCELLED", r"cancelad[oa]s?"),
        ("DRAFT", r"(?:em )?rascunhos?"),
    ],
    "CTE": [
        ("DIVERGENT", r"(?:com |em )?divergen\w+"),
        ("CANCELLED", r"cancelad[oa]s?"),
        ("PENDING", r"pendentes?|aguardando(?: \w+)?"),
        ("VALID", r"valid[oa]s?|conferid[oa]s?"),
    ],
    "INVOICE": [
        ("DIVERGENT", r"(?:com |em )?divergen\w+"),
        ("OVERDUE", r"vencid[oa]s?|atrasad[oa]s?|em atraso"),
        (
            "UNDER_AUDIT",
            r"aguard\w+ (?:\w+ )?aprovac\w+|(?:em|sob) auditoria|em analise",
        ),
        ("SUBMITTED", r"aguard\w+(?: (?:\w+ )?auditoria)?"),
        ("APPROVED_FOR_PAYMENT", r"aprovad[oa]s?(?: para (?:o )?pagamento)?"),
        ("OPEN", r"(?:em )?abert[oa]s?|a pagar|a receber|pendentes?|nao pag[oa]s?"),
        ("PAID", r"pag[oa]s?|pagamos|quitad[oa]s?"),
        ("CANCELLED", r"cancelad[oa]s?"),
        ("DRAFT", r"(?:em )?rascunhos?"),
    ],
    "AUDIT": [
        ("DIVERGENT", r"(?:com |em )?divergen\w+"),
        ("APPROVED", r"aprovad[oa]s?"),
        ("UNDER_REVIEW", r"em analise|pendentes?|aguard\w+(?: \w+)?"),
    ],
    "ISSUE": [
        ("OVERDUE", r"vencid[oa]s?|atrasad[oa]s?|em atraso"),
        ("IN_PROGRESS", r"em tratamento|em andamento"),
        ("RESOLVED", r"resolvid[oa]s?|fechad[oa]s?|concluid[oa]s?"),
        ("OPEN", r"(?:em )?abert[oa]s?|pendentes?|ativ[oa]s?"),
    ],
}
OPERATIONS = [
    ("AVERAGE", r"em media|medi[oa]s?|ticket medio"),
    ("HIGHEST", r"(?:mais (?:car|alt)[oa]s?|maior(?:es)?)(?: valor(?:es)?)?"),
    ("LOWEST", r"(?:mais (?:barat|baix)[oa]s?|menor(?:es)?)(?: valor(?:es)?)?"),
    ("LATEST", r"ultim[oa]s?|mais recentes?"),
    ("COUNT", r"quant[oa]s|quantidade|numero de|qtd"),
    ("SUM", r"quanto|valor(?:es)?(?: total)?|soma(?:m|r)?|montante|total"),
    ("LIST", r"quais|listar?|liste|mostr[ae]r?|detalh\w+|exib\w+"),
]
GROUPS = {
    "PARTY": r"transportadoras?|embarcador(?:es)?|clientes?|empresas?",
    "STATUS": r"status|situac(?:ao|oes)",
    "ROUTE": r"rotas?",
    "PRODUCT": r"produtos?",
}
MONTHS = (
    "janeiro fevereiro marco abril maio junho julho agosto setembro outubro "
    "novembro dezembro"
).split()
STATES = set(
    "ac al ap am ba ce df es go ma mt ms mg pa pb pr pe pi rj rn rs ro rr sc sp "
    "se to".split()
)
# Words that say nothing about which records are wanted.
STOPWORDS = set(
    "a o as os um uma uns umas de do da dos das em no na nos nas e ou com sem por "
    "pelo pela pelos pelas para pra pro ao aos que qual quais como me nos eu voce "
    "ele ela eles elas meu meus minha minhas nosso nossos nossa nossas seu seus sua "
    "suas este esta estes estas esse essa esses essas isso isto aquele aquela ser "
    "sao foi foram era eram estao estou esta estamos estava tem tenho temos tinha "
    "tive tivemos teve ha existe existem houve ja ainda ate agora mais menos muito "
    "todo todos toda todas cada algum alguma alguns algumas nenhum nenhuma so "
    "apenas sobre entre desde dia dias data periodo mes ano semana abrimos abri "
    "abriu criamos criei criad criado criados criada criadas geramos gerado gerados "
    "gerada geradas fechamos fechei fechado fechados fizemos fiz feito feitos feita "
    "feitas recebemos recebi recebido recebidos recebida recebidas enviamos enviei "
    "enviado enviados enviada enviadas emitimos emiti emitido emitidos emitida "
    "emitidas lancamos registrado registrados registrada registradas cadastrado "
    "cadastrados publicado publicados publicada publicadas novo novos nova novas "
    "hoje proa sistema filial empresa empresas transportadora transportadoras "
    "embarcador embarcadores cliente clientes rota rotas produto produtos frete "
    "fretes status situacao registro registros dados favor gostaria quero queria "
    "preciso saber ver consegue pode poderia diga diz fala informe la aqui nao sim "
    "ok oi ola bom boa tarde noite ai entao tambem r valor".split()
)


@dataclass
class Question:
    plan: ChatPlan
    # Leftover words that may be names, confirmed later against the records.
    candidates: list[str] = field(default_factory=list)
    # Candidates written as proper names: they cannot be silently ignored.
    names: dict[str, str] = field(default_factory=dict)
    # Words preceded by "para": the destination of a route.
    destinations: set[str] = field(default_factory=set)


class _Text:
    def __init__(self, message):
        self.rest = re.sub(r"\s+", " ", plain(message))

    def take(self, pattern):
        match = re.search(rf"(?<!\w)(?:{pattern})(?!\w)", self.rest)
        if match:
            self.rest = f"{self.rest[: match.start()]} | {self.rest[match.end() :]}"
        return match


def _month(year, month):
    return date(year, month, 1), date(year, month, monthrange(year, month)[1])


def _shift(today, months):
    index = today.year * 12 + today.month - 1 + months
    return _month(index // 12, index % 12 + 1)


def _day(match, today):
    day, month, year = match
    year = int(year) if year else today.year
    try:
        return date(year + 2000 if year < 100 else year, int(month), int(day))
    except ValueError:
        return None


def period(text, today):
    """Removes the period from ``text`` and returns its first and last day."""
    week = today - timedelta(days=today.weekday())
    this = r"(?:d?est[ae]|n?est[ae]|d?ess[ae]|n?ess[ae]|d[ao]|n[ao])"
    last, following = r"(?:passad[oa]|anterior)", r"(?:que vem|seguinte)"
    day = r"(\d{1,2})/(\d{1,2})(?:/(\d{4}|\d{2}))?"
    if match := text.take(rf"(?:entre|de|do dia)? ?{day} (?:e|a|ate) (?:o dia )?{day}"):
        start, end = _day(match.groups()[:3], today), _day(match.groups()[3:], today)
        if start and end:
            return min(start, end), max(start, end)
    if match := text.take(rf"(?:desde|a partir de) (?:o dia )?{day}"):
        return _day(match.groups(), today), None
    if match := text.take(rf"(?:(?:no|do|em) )?(?:dia )?{day}"):
        chosen = _day(match.groups(), today)
        return chosen, chosen
    if match := text.take(r"(?:n?os )?ultim[oa]s (\d{1,3}) (dias|semanas|meses)"):
        size = int(match[1])
        if match[2] == "meses":
            return _shift(today, 1 - max(size, 1))[0], today
        return today - timedelta(
            days=size * (7 if match[2] == "semanas" else 1) - 1
        ), today
    if match := text.take(r"(?:n?os )?proxim[oa]s (\d{1,3}) (dias|semanas)"):
        size = int(match[1]) * (7 if match[2] == "semanas" else 1)
        return today, today + timedelta(days=size)
    if match := text.take(
        rf"(?:em|de|no mes de) ({'|'.join(MONTHS)})(?: de (\d{{4}}))?"
    ):
        number = MONTHS.index(match[1]) + 1
        # Without a year, the month closest to now: "dezembro" asked in January
        # is the one that just ended.
        year = int(match[2] or today.year)
        if not match[2] and number - today.month > 6:
            year -= 1
        return _month(year, number)
    fixed = [
        (r"anteontem", (today - timedelta(days=2),) * 2),
        (r"(?:de |do dia de )?hoje", (today, today)),
        (r"(?:de )?ontem", (today - timedelta(days=1),) * 2),
        (r"(?:de )?amanha", (today + timedelta(days=1),) * 2),
        (
            rf"(?:(?:n?a|da) )?(?:semana {last}|ultima semana)",
            (week - timedelta(days=7), week - timedelta(days=1)),
        ),
        (
            rf"(?:(?:n?a|da) )?(?:proxima semana|semana {following})",
            (week + timedelta(days=7), week + timedelta(days=13)),
        ),
        (rf"(?:{this} )?semana(?: atual)?", (week, week + timedelta(days=6))),
        (rf"(?:(?:n?o|do) )?(?:mes {last}|ultimo mes)", _shift(today, -1)),
        (rf"(?:(?:n?o|do) )?(?:proximo mes|mes {following})", _shift(today, 1)),
        (rf"(?:{this} mes|mes atual)", _shift(today, 0)),
        (
            rf"(?:(?:n?o|do) )?(?:ano {last}|ultimo ano)",
            (date(today.year - 1, 1, 1), date(today.year - 1, 12, 31)),
        ),
        (
            rf"(?:{this} ano|ano atual)",
            (date(today.year, 1, 1), date(today.year, 12, 31)),
        ),
    ]
    for pattern, dates in fixed:
        if text.take(pattern):
            return dates
    if match := text.take(r"(?:em|de) (20\d\d)"):
        return date(int(match[1]), 1, 1), date(int(match[1]), 12, 31)
    return None, None


def _entity(text):
    found = []
    for entity, pattern in ENTITIES.items():
        match = re.search(rf"(?<!\w)(?:{pattern})(?!\w)", text.rest)
        if match:
            found.append((match.start(), entity))
    if not found:
        return None
    # "Demandas em cotação" and "faturas em auditoria" start with the subject.
    entity = min(found)[1]
    text.take(ENTITIES[entity])
    return entity


def _group(text):
    for key, pattern in GROUPS.items():
        if text.take(rf"por (?:{pattern})"):
            return key
    for key, pattern in GROUPS.items():
        if key != "STATUS" and re.search(
            rf"\b(?:qual|quais|que)(?: [ao]s?)? (?:{pattern})\b.*\bmais\b"
            r"(?! (?:car|barat|alt|baix|recente))",
            text.rest,
        ):
            return key
    return None


def parse(message, today, context=None):
    """The question as a plan, or None when no record is being asked for."""
    text = _Text(message)
    code = text.take(r"(fat|ctr|dem|bid|prop|aud|pen)-\d{4}-\w+")
    if code:
        return Question(
            ChatPlan(entity=CODES[code[1].upper()], code=code[0].strip().upper())
        )
    values = {}
    values["date_from"], values["date_to"] = period(text, today)
    if group := _group(text):
        values |= {"operation": "GROUP", "group_by": group}
    entity = _entity(text)
    volume = text.take(r"toneladas?|volumes?|peso")
    operation = next((key for key, pattern in OPERATIONS if text.take(pattern)), None)
    if volume:
        values["measure"] = "VOLUME"
        if operation in {None, "COUNT"}:
            operation = "SUM"
    if operation and not group:
        values["operation"] = operation
    if entity is None and operation in {"COUNT", "SUM", "AVERAGE"}:
        entity = next((key for key, verb in VERBS.items() if text.take(verb)), None)
    due = text.take(
        r"venc(?:e|em|er|endo|imento|imentos|eram|eu|erao)|prazos?|encerr(?:a|am|ando)"
        r"|expir(?:a|am|ando)|validade|carreg\w+"
    )
    continued = entity is None and context is not None
    subject = entity or (context.entity if context else None)
    if subject is None:
        return None
    if text.take(r"critic[oa]s?"):
        values["critical"] = True
    # Two passes: "quais faturas aguardam" keeps only the first status found.
    for status, pattern in STATUSES[subject]:
        match = text.take(pattern)
        if match:
            opened = re.fullmatch(r"abert[oa]s?", match[0])
            # "Pendências abertas hoje" are the ones created today.
            if not (opened and values["date_from"] and not due):
                values["status"] = status
            break
    if due or (values["date_from"] and values["date_from"] > today):
        values["date_field"] = "DUE"

    originals = re.findall(r"[^\W_]+", message)
    written = {plain(word): word for word in originals}
    shouting = message.upper() == message
    leftovers = [
        word
        for word in re.findall(r"[a-z0-9]+", text.rest)
        if word not in STOPWORDS
        and (len(word) > 2 or (word in STATES and written.get(word, "").isupper()))
    ][:8]
    first = plain(originals[0]) if originals else ""
    names = {
        word: written[word]
        for word in leftovers
        if written.get(word, "")[:1].isupper() and word != first and not shouting
    }
    destinations = set(re.findall(r"\b(?:para|pra) (?:o |a )?(\w+)", plain(message)))

    values = {key: value for key, value in values.items() if value not in (None, False)}
    if continued:
        follows = re.match(r"\s*(?:e|mas|e os|e as)\b[ ,]", plain(message))
        if not (values or (follows and leftovers)) or (leftovers and not follows):
            return None
        previous = context.model_dump(exclude_none=True, exclude={"code"})
        if "date_from" in values or "date_to" in values:
            previous.pop("date_from", None), previous.pop("date_to", None)
        if leftovers:
            previous.pop("text", None)
        if "operation" in values and values["operation"] != "GROUP":
            previous.pop("group_by", None)
        values = previous | values
    elif context and re.match(r"\s*e (?:[ao]s?|quant\w+) ", plain(message)):
        # "E as faturas?" changes the subject and keeps the period.
        if "date_from" not in values and context.date_field == "CREATED":
            for key in ("date_from", "date_to"):
                if getattr(context, key):
                    values[key] = getattr(context, key)
    plan = ChatPlan(**({"entity": subject} | values | {"entity": subject}))
    return Question(plan, leftovers, names, destinations)
