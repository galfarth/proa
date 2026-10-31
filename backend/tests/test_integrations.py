"""Public HTTP is mocked: this suite never requires the internet."""

from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api.dependencies.auth import get_current_profile
from app.api.routes import integrations
from app.integrations import providers
from app.integrations.identifiers import cnpj
from app.integrations.service import LookupService
from app.main import create_app

CEP = {
    "cep": "01001000",
    "street": "Praça da Sé",
    "neighborhood": "Sé",
    "city": "São Paulo",
    "state": "SP",
}
VIA = {
    "cep": "01001-000",
    "logradouro": "Praça da Sé",
    "bairro": "Sé",
    "localidade": "São Paulo",
    "uf": "SP",
}
CNPJ = {
    "cnpj": "11222333000181",
    "razao_social": "Empresa Exemplo LTDA",
    "nome_fantasia": "Exemplo",
    "cep": "01001000",
    "descricao_tipo_de_logradouro": "PRAÇA",
    "logradouro": "DA SÉ",
    "numero": "10",
    "complemento": "Sala 2",
    "bairro": "Sé",
    "municipio": "São Paulo",
    "uf": "SP",
    "qsa": [{"nome_socio": "Never expose"}],
    "ddd_telefone_1": "(11) 90000-0000",
    "email": "contato@example.test",
}


@pytest.fixture
def harness(monkeypatch):
    calls, replies = [], []

    def handle(request):
        calls.append(request)
        response = replies.pop(0)
        if isinstance(response, Exception):
            raise response
        return response

    original = httpx.Client
    transport = httpx.MockTransport(handle)
    monkeypatch.setattr(
        providers.httpx,
        "Client",
        lambda **kwargs: original(transport=transport, **kwargs),
    )
    service = LookupService()
    monkeypatch.setattr(integrations, "service", service)
    app = create_app()
    app.dependency_overrides[get_current_profile] = lambda: SimpleNamespace(id=uuid4())
    with TestClient(app) as client:
        yield client, calls, replies, service


def test_cep_success_normalization_cache(harness):
    c, calls, replies, _ = harness
    replies.append(httpx.Response(200, json=CEP))
    r = c.get("/api/v1/integrations/postal-code/01001-000")
    assert r.status_code == 200 and r.json()["postal_code"] == "01001000"
    assert r.json()["city"] == "São Paulo" and r.json()["number"] == ""
    assert r.headers["cache-control"] == "no-store"
    assert c.get("/api/v1/integrations/postal-code/01001000").json() == r.json()
    assert len(calls) == 1 and "authorization" not in calls[0].headers


@pytest.mark.parametrize(
    "value", ["123", "abcdefgh", "00000000", "123456789", "01001A00"]
)
def test_invalid_cep_does_not_call_provider(harness, value):
    c, calls, _, _ = harness
    assert c.get("/api/v1/integrations/postal-code/" + value).status_code == 422
    assert not calls


@pytest.mark.parametrize(
    "failure",
    [
        httpx.Response(500),
        httpx.Response(429, headers={"Retry-After": "120"}),
        httpx.Response(200, json={"unexpected": True}),
        httpx.ReadTimeout("offline"),
        httpx.Response(404),
    ],
)
def test_cep_fallback(harness, failure):
    c, calls, replies, _ = harness
    replies.extend([failure, httpx.Response(200, json=VIA)])
    result = c.get("/api/v1/integrations/postal-code/01001000")
    assert result.status_code == 200 and result.json()["provider"] == "ViaCEP"
    assert [r.url.host for r in calls] == ["brasilapi.com.br", "viacep.com.br"]


def test_nonexistent_cep_negative_cache(harness):
    c, calls, replies, _ = harness
    replies.extend([httpx.Response(404), httpx.Response(200, json={"erro": "true"})])
    for _ in range(2):
        result = c.get("/api/v1/integrations/postal-code/99999999")
        assert result.status_code == 404 and "manualmente" in result.json()["detail"]
    assert len(calls) == 2


def test_all_providers_unavailable_manual_path(harness):
    c, calls, replies, _ = harness
    replies.extend([httpx.ConnectError("offline"), httpx.ReadTimeout("timeout")])
    for _ in range(2):
        result = c.get("/api/v1/integrations/postal-code/01001000")
        assert result.status_code == 503 and "manualmente" in result.json()["detail"]
    assert len(calls) == 2


def test_rate_limit_cooldown(harness):
    c, calls, replies, _ = harness
    replies.extend(
        [
            httpx.Response(429, headers={"Retry-After": "120"}),
            httpx.Response(200, json=VIA),
            httpx.Response(200, json={**VIA, "cep": "01001-001"}),
        ]
    )
    assert c.get("/api/v1/integrations/postal-code/01001000").status_code == 200
    assert c.get("/api/v1/integrations/postal-code/01001001").status_code == 200
    assert [r.url.host for r in calls].count("brasilapi.com.br") == 1


def test_cnpj_allowlist(harness):
    c, calls, replies, _ = harness
    replies.append(httpx.Response(200, json=CNPJ))
    result = c.get("/api/v1/integrations/cnpj/11222333000181")
    assert result.status_code == 200
    data = result.json()
    assert data["legal_name"] == CNPJ["razao_social"]
    assert data["trade_name"] == "Exemplo" and data["number"] == "10"
    assert data["street"] == "PRAÇA DA SÉ" and data["complement"] == "Sala 2"
    assert "qsa" not in data and len(calls) == 1
    assert data["contact_phone"] == "11900000000"
    assert data["contact_email"] == "contato@example.test"


def test_partial_cnpj_with_invalid_optional_contacts_still_resolves(harness):
    client, _, replies, _ = harness
    replies.append(
        httpx.Response(200, json={**CNPJ, "ddd_telefone_1": "abc", "email": "invalid"})
    )
    response = client.get("/api/v1/integrations/cnpj/11222333000181")
    assert response.status_code == 200
    assert response.json()["contact_phone"] == response.json()["contact_email"] == ""


@pytest.mark.parametrize(
    "value", ["11222333000180", "00000000000000", "123", "112223330001810"]
)
def test_invalid_cnpj_no_request(harness, value):
    c, calls, _, _ = harness
    assert c.get("/api/v1/integrations/cnpj/" + value).status_code == 422
    assert not calls


def test_unavailable_cnpj(harness):
    c, _, replies, _ = harness
    replies.append(httpx.ReadTimeout("timeout"))
    assert c.get("/api/v1/integrations/cnpj/11222333000181").status_code == 503


def test_alphanumeric_cnpj_checksum():
    assert cnpj("00.000.000/E08G-12") == "00000000E08G12"
    assert cnpj("11.222.333/0001-81") == "11222333000181"
    with pytest.raises(ValueError):
        cnpj("00.000.000/E08G-13")


def test_cache_expiry_and_coalescing(harness, monkeypatch):
    _, calls, replies, service = harness
    clock = [10.0]
    monkeypatch.setattr("app.integrations.service.monotonic", lambda: clock[0])
    replies.append(httpx.Response(200, json=CEP))
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(
            pool.map(
                lambda _: service.lookup("postal-code", "01001000", "actor"), range(4)
            )
        )
    assert len(calls) == 1 and all(r.city == "São Paulo" for r in results)
    clock[0] += 86401
    replies.append(httpx.Response(200, json=CEP))
    service.lookup("postal-code", "01001000", "actor")
    assert len(calls) == 2


def test_user_rate_limit(harness):
    _, calls, replies, service = harness
    replies.append(httpx.Response(200, json=CEP))
    for _ in range(30):
        service.lookup("postal-code", "01001000", "same-user")
    with pytest.raises(HTTPException) as exc:
        service.lookup("postal-code", "01001000", "same-user")
    assert exc.value.status_code == 429 and len(calls) == 1


def test_requires_auth():
    with TestClient(create_app()) as client:
        assert (
            client.get("/api/v1/integrations/postal-code/01001000").status_code == 401
        )


def test_ibge_municipality_lookup_is_authenticated_and_reports_source(
    harness, monkeypatch
):
    c, _, _, _ = harness
    monkeypatch.setattr(
        integrations,
        "find_municipalities",
        lambda query, state: [
            {"ibge_code": "3550308", "name": "São Paulo", "state": "SP"}
        ],
    )
    result = c.get("/api/v1/integrations/municipalities?query=paulo&state=SP")
    assert result.status_code == 200
    assert result.json() == {
        "source": "IBGE — API de Localidades",
        "items": [{"ibge_code": "3550308", "name": "São Paulo", "state": "SP"}],
    }
    assert result.headers["cache-control"] == "private, max-age=3600"


def test_cnpj_partial_address_remains_usable(harness):
    c, _, replies, _ = harness
    replies.append(
        httpx.Response(200, json={**CNPJ, "cep": "00000000", "nome_fantasia": None})
    )
    result = c.get("/api/v1/integrations/cnpj/11222333000181")
    assert result.status_code == 200
    assert result.json()["postal_code"] == ""
    assert result.json()["legal_name"] == CNPJ["razao_social"]


def test_municipality_endpoint_searches_real_bundled_catalog_without_network(harness):
    client, calls, _, _ = harness
    response = client.get("/api/v1/integrations/municipalities?query=blumenau&state=SC")
    assert response.status_code == 200
    assert response.json()["items"] == [
        {"ibge_code": "4202404", "name": "Blumenau", "state": "SC"}
    ]
    assert calls == []


def test_missing_municipality_catalog_returns_useful_error(harness, monkeypatch):
    def unavailable(*args):
        raise FileNotFoundError("catalog missing")

    monkeypatch.setattr(integrations, "find_municipalities", unavailable)
    client, _, _, _ = harness
    response = client.get("/api/v1/integrations/municipalities?query=Blumenau")
    assert response.status_code == 503
    assert "IBGE" in response.json()["detail"]
