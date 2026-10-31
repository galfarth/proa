"""Read-only searches over the bundled official IBGE Localidades snapshot."""

import gzip
import hashlib
import json
import unicodedata
from functools import lru_cache
from pathlib import Path

BUNDLED_REGISTRY = Path(__file__).parent / "data" / "ibge_municipalities.json.gz"
IBGE_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
VALID_STATES = frozenset(
    "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE "
    "TO".split()
)


def _normalize(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value.casefold())
    return "".join(char for char in decomposed if not unicodedata.combining(char))


@lru_cache(maxsize=1)
def _municipality_registry() -> tuple[dict, ...]:
    metadata = json.loads(
        BUNDLED_REGISTRY.with_name("ibge_municipalities.metadata.json").read_text(
            encoding="utf-8"
        )
    )
    payload = gzip.decompress(BUNDLED_REGISTRY.read_bytes())
    if hashlib.sha256(payload).hexdigest() != metadata["sha256"]:
        raise ValueError("IBGE municipality registry integrity check failed")
    records = json.loads(payload)
    if not isinstance(records, list) or not records:
        raise ValueError("IBGE municipality registry is empty")
    normalized = []
    codes = set()
    for item in records:
        immediate = item.get("regiao-imediata") or {}
        intermediate = immediate.get("regiao-intermediaria") or {}
        micro = item.get("microrregiao") or {}
        meso = micro.get("mesorregiao") or {}
        uf = meso.get("UF") or intermediate.get("UF") or {}
        code = str(item.get("id", ""))
        state = uf.get("sigla")
        if (
            len(code) != 7
            or not code.isdigit()
            or not isinstance(item.get("nome"), str)
            or not item["nome"].strip()
            or state not in VALID_STATES
            or code in codes
        ):
            raise ValueError("Invalid or duplicate IBGE municipality")
        codes.add(code)
        normalized.append({"ibge_code": code, "name": item["nome"], "state": state})
    if len(normalized) != metadata["municipalities"]:
        raise ValueError("IBGE municipality registry count mismatch")
    return tuple(normalized)


def find_municipalities(query: str, state: str | None = None) -> list[dict]:
    term = _normalize(query.strip())
    uf = state.strip().upper() if state else None
    if len(term) < 2:
        raise ValueError("Search must contain at least two characters")
    if uf and uf not in VALID_STATES:
        raise ValueError("Unknown Brazilian state")
    matches = [
        item
        for item in _municipality_registry()
        if (not uf or item["state"] == uf) and term in _normalize(item["name"])
    ]
    return sorted(matches, key=lambda item: (_normalize(item["name"]), item["state"]))[
        :25
    ]
