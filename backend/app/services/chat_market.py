"""Answer freight-estimate questions with the published CONAB monthly model.

Only the integrity-checked artifact served by ``app.ml.market`` is used; no value
is produced for routes outside its coverage.
"""

import re
import unicodedata

from app.ml.market.service import overview

MONTHS = "jan fev mar abr mai jun jul ago set out nov dez".split()
MODEL_NAMES = {
    "BASELINE": "Persistência (último mês)",
    "RLM": "Regressão linear múltipla",
    "SVR": "SVR",
    "MLP": "Rede neural MLP",
}
PAGE = {"label": "Abrir análise preditiva", "to": "/app/intelligence/predictions"}


def _normalize(text: str) -> str:
    return "".join(
        c
        for c in unicodedata.normalize("NFD", text.lower())
        if not unicodedata.combining(c)
    )


def _month(value: str | None) -> str:
    if not value or not re.fullmatch(r"\d{4}-\d{2}", value):
        return value or "—"
    year, month = value.split("-")
    return f"{MONTHS[int(month) - 1]}/{year}"


def _brl(value: float) -> str:
    text = f"{value:,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")
    return f"R$ {text}"


def _position(city: str, message: str) -> int:
    found = re.search(rf"\b{re.escape(_normalize(city))}\b", message)
    return found.start() if found else -1


def market_answer(message: str) -> dict | None:
    """Return a reply for covered routes mentioned in ``message``, else None.

    ``message`` must already be normalized (lowercase, without accents).
    """
    data = overview()
    if data.status != "READY" or not data.estimates:
        return None
    scored = []
    for item in data.estimates:
        origin = _position(item.route.origin_city, message)
        destination = _position(item.route.destination_city, message)
        if origin >= 0 and destination >= 0 and origin < destination:
            scored.append((2, item))
        elif origin >= 0 or destination >= 0:
            scored.append((1, item))
    if not scored:
        return None
    best = max(score for score, _ in scored)
    matches = [item for score, item in scored if score == best]
    target, reference = _month(data.target_month), _month(data.reference_month)
    metrics = data.models.get(data.selected_model or "")
    method = MODEL_NAMES.get(data.selected_model or "", data.selected_model)
    error = (
        f", com erro médio de {_brl(metrics.test.MAE)}/t no teste temporal"
        if metrics
        else ""
    )
    items = [
        {
            "route": f"{item.route.origin_city}/{item.route.origin_state} → "
            f"{item.route.destination_city}/{item.route.destination_state}",
            "estimate": f"{_brl(item.price_brl_t)}/t",
            "reference": f"{reference}: {_brl(item.route.last_price_brl_t)}/t",
        }
        for item in matches
    ]
    caveat = (
        "É uma referência mensal de mercado da pesquisa CONAB, não uma cotação "
        "de viagem; o piso ANTT é calculado separadamente."
    )
    if best == 2 and len(matches) == 1:
        item = matches[0]
        answer = (
            f"Estimativa para {target} na rota {items[0]['route']}: "
            f"{_brl(item.price_brl_t)}/t. Último preço pesquisado pela CONAB "
            f"({reference}): {_brl(item.route.last_price_brl_t)}/t. "
            f"Método: {method}{error}. {caveat}"
        )
    else:
        answer = (
            f"Encontrei {len(matches)} rotas monitoradas relacionadas à sua "
            f"pergunta. Estimativas para {target} pelo método {method}{error}. "
            f"{caveat}"
        )
    return dict(
        intent="MARKET_ESTIMATE",
        answer=answer,
        items=items,
        links=[PAGE],
        examples=[],
    )
