"""Cached, read-only lookups against the official IBGE Localidades API."""

import gzip
import json
import time
import unicodedata
from functools import lru_cache
from urllib.request import Request, urlopen

IBGE_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
VALID_STATES = frozenset(
    "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE "
    "TO".split()
)


def _normalize(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value.casefold())
    return "".join(char for char in decomposed if not unicodedata.combining(char))


@lru_cache(maxsize=2)
def _municipality_registry(cache_day: int) -> tuple[dict, ...]:
    request = Request(
        IBGE_URL, headers={"Accept": "application/json", "User-Agent": "PROA/1.0"}
    )
    with urlopen(request, timeout=5) as response:
        if response.status != 200:
            raise OSError("IBGE returned a non-success status")
        payload = response.read()
        if payload.startswith(b"\x1f\x8b"):
            payload = gzip.decompress(payload)
        records = json.loads(payload)
    normalized = []
    for item in records:
        immediate = item.get("regiao-imediata") or {}
        intermediate = immediate.get("regiao-intermediaria") or {}
        micro = item.get("microrregiao") or {}
        meso = micro.get("mesorregiao") or {}
        uf = meso.get("UF") or intermediate.get("UF")
        if not uf or not item.get("id") or not item.get("nome"):
            continue
        normalized.append(
            {"ibge_code": str(item["id"]), "name": item["nome"], "state": uf["sigla"]}
        )
    if not normalized:
        raise ValueError("IBGE municipality registry is empty")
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
        for item in _municipality_registry(int(time.time() // 86400))
        if (not uf or item["state"] == uf) and term in _normalize(item["name"])
    ]
    return sorted(matches, key=lambda item: (_normalize(item["name"]), item["state"]))[
        :25
    ]
