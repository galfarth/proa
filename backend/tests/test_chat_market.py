# ruff: noqa: F811
from unittest.mock import patch

from test_auth import app_db, identity  # noqa: F401
from test_chat_workflows import ask
from test_market_estimates import bundle  # noqa: F401
from test_quotation import world  # noqa: F401

from app.services import chat_market
from app.services.chat_market import market_answer


def test_named_route_returns_the_published_estimate(bundle, monkeypatch):
    monkeypatch.setattr(chat_market, "overview", lambda: original(bundle))
    reply = market_answer("qual o frete estimado de joinville para itajai?")
    assert reply["intent"] == "MARKET_ESTIMATE"
    assert "R$ 120,00/t" in reply["answer"] and "out/2026" in reply["answer"]
    assert "não uma cotação" in reply["answer"] and "piso ANTT" in reply["answer"]
    assert reply["items"] == [
        {
            "route": "Joinville/SC → Itajaí/SC",
            "estimate": "R$ 120,00/t",
            "reference": "set/2026: R$ 120,00/t",
        }
    ]


def test_reverse_or_partial_mentions_list_related_routes(bundle, monkeypatch):
    monkeypatch.setattr(chat_market, "overview", lambda: original(bundle))
    reply = market_answer("frete estimado para itajai")
    assert reply["intent"] == "MARKET_ESTIMATE"
    assert reply["answer"].startswith("Encontrei 1 rotas")
    assert market_answer("frete estimado de curitiba para manaus") is None


def test_unavailable_artifact_never_invents_values(bundle, monkeypatch):
    (bundle / "market-test/model.joblib").write_bytes(b"tampered")
    monkeypatch.setattr(chat_market, "overview", lambda: original(bundle))
    assert market_answer("frete estimado de joinville para itajai") is None


def test_chat_endpoint_answers_shipper_and_denies_carrier(world, bundle, monkeypatch):
    monkeypatch.setattr(chat_market, "overview", lambda: original(bundle))
    with patch("app.services.chat_ai.guidance") as external:
        shipper = ask(
            world, "shipper", "Qual o frete estimado de Joinville para Itajaí?"
        )
        carrier = ask(
            world, "carrier", "Qual o frete estimado de Joinville para Itajaí?"
        )
        external.assert_not_called()
    assert shipper.status_code == 200
    assert shipper.json()["intent"] == "MARKET_ESTIMATE"
    assert shipper.json()["items"][0]["estimate"] == "R$ 120,00/t"
    assert (
        carrier.json()["items"] == [] and "não tem acesso" in carrier.json()["answer"]
    )


original = chat_market.overview
