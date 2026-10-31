"""Searches use official persisted data and never require an external API."""

import gzip
import hashlib
import json

import pytest

from app.integrations import municipalities
from app.ml.preprocessing.ibge_import import write_bundle


@pytest.fixture(autouse=True)
def clear_registry_cache():
    municipalities._municipality_registry.cache_clear()
    yield
    municipalities._municipality_registry.cache_clear()


@pytest.fixture
def ibge_registry(monkeypatch, tmp_path):
    records = [
        {
            "id": 3550308,
            "nome": "São Paulo",
            "microrregiao": {"mesorregiao": {"UF": {"sigla": "SP"}}},
        },
        {
            "id": 4218302,
            "nome": "São Francisco do Sul",
            "regiao-imediata": {"regiao-intermediaria": {"UF": {"sigla": "SC"}}},
        },
    ]
    payload = json.dumps(records).encode()
    path = tmp_path / "ibge_municipalities.json.gz"
    write_bundle(
        payload,
        {
            "sha256": hashlib.sha256(payload).hexdigest(),
            "municipalities": 2,
        },
        path,
    )
    monkeypatch.setattr(municipalities, "BUNDLED_REGISTRY", path)
    return path


def test_ibge_lookup_normalizes_names_state_and_caches_bundle(ibge_registry):
    assert municipalities.find_municipalities("sao paulo", "sp") == [
        {"ibge_code": "3550308", "name": "São Paulo", "state": "SP"}
    ]
    ibge_registry.unlink()  # Further searches use the validated in-memory snapshot.
    assert (
        municipalities.find_municipalities("francisco", "SC")[0]["ibge_code"]
        == "4218302"
    )
    assert municipalities.find_municipalities("Paulo", "SC") == []


@pytest.mark.parametrize(("query", "state"), [("s", None), ("São", "XX")])
def test_ibge_rejects_invalid_search_without_loading_registry(
    monkeypatch, query, state
):
    def unexpected_load():
        pytest.fail("Invalid searches must not load the catalog")

    monkeypatch.setattr(municipalities, "_municipality_registry", unexpected_load)
    with pytest.raises(ValueError):
        municipalities.find_municipalities(query, state)


def test_real_official_bundle_is_complete_and_works_without_network(monkeypatch):
    def unavailable(*args, **kwargs):
        pytest.fail("Municipality searches must not depend on the IBGE network")

    monkeypatch.setattr("urllib.request.urlopen", unavailable)
    registry = municipalities._municipality_registry()
    assert len(registry) == 5571
    assert {item["state"] for item in registry} == municipalities.VALID_STATES
    for query, state, code in [
        ("Blumenau", "SC", "4202404"),
        ("Unai", "MG", "3170404"),
        ("Sao Paulo", "SP", "3550308"),
    ]:
        assert municipalities.find_municipalities(query, state)[0]["ibge_code"] == code


def test_bundle_corruption_is_rejected(ibge_registry):
    ibge_registry.write_bytes(gzip.compress(b"[]", mtime=0))
    with pytest.raises(ValueError, match="integrity"):
        municipalities.find_municipalities("São")


def test_missing_bundle_fails_explicitly(ibge_registry):
    ibge_registry.unlink()
    with pytest.raises(FileNotFoundError):
        municipalities.find_municipalities("São")


def test_bundle_count_mismatch_is_rejected(ibge_registry):
    path = ibge_registry.with_name("ibge_municipalities.metadata.json")
    metadata = json.loads(path.read_text())
    path.write_text(json.dumps({**metadata, "municipalities": 3}))
    with pytest.raises(ValueError, match="count mismatch"):
        municipalities.find_municipalities("São")
