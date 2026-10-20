import gzip
import json
from io import BytesIO

import pytest

from app.integrations import municipalities


@pytest.fixture
def ibge_registry(monkeypatch):
    calls = []
    records = [
        {
            "id": 3550308,
            "nome": "São Paulo",
            "microrregiao": {
                "mesorregiao": {"UF": {"sigla": "SP"}},
            },
        },
        {
            "id": 4218302,
            "nome": "São Francisco do Sul",
            "microrregiao": {
                "mesorregiao": {"UF": {"sigla": "SC"}},
            },
        },
    ]

    class Response(BytesIO):
        status = 200

    def response(*args, **kwargs):
        calls.append(args[0])
        return Response(gzip.compress(json.dumps(records).encode()))

    municipalities._municipality_registry.cache_clear()
    monkeypatch.setattr(municipalities, "urlopen", response)
    yield calls
    municipalities._municipality_registry.cache_clear()


def test_ibge_lookup_normalizes_names_state_and_daily_cache(ibge_registry, monkeypatch):
    clock = [86400 * 20000]
    monkeypatch.setattr(municipalities.time, "time", lambda: clock[0])

    matches = municipalities.find_municipalities("sao paulo", "sp")
    assert matches == [{"ibge_code": "3550308", "name": "São Paulo", "state": "SP"}]
    assert (
        municipalities.find_municipalities("francisco", "SC")[0]["ibge_code"]
        == "4218302"
    )
    assert len(ibge_registry) == 1

    clock[0] += 86400
    municipalities.find_municipalities("São", "SP")
    assert len(ibge_registry) == 2


@pytest.mark.parametrize(("query", "state"), [("s", None), ("São", "XX")])
def test_ibge_rejects_invalid_search_without_external_request(
    ibge_registry, query, state
):
    with pytest.raises(ValueError):
        municipalities.find_municipalities(query, state)
    assert ibge_registry == []
