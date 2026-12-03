# ruff: noqa: F811
from unittest.mock import patch
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401

from app.core.config import Settings
from app.services import chat_ai


def configured(**kwargs):
    return Settings(
        _env_file=None,
        groq_api_key="test-placeholder",
        **kwargs,
    )


def test_optional_ai_never_called_without_consent_or_for_operational_data(world):
    payload = {
        "company_id": world["shipper"]["company_id"],
        "branch_id": world["shipper"]["branch_id"],
        "message": "Explique logística reversa",
    }
    with patch("app.services.chat_ai.guidance") as external:
        c, h = world["client"], world["shipper"]["headers"]
        assert (
            c.post("/api/v1/chat/messages", headers=h, json=payload).json()["intent"]
            == "UNKNOWN"
        )
        result = c.post(
            "/api/v1/chat/messages",
            headers=h,
            json={
                **payload,
                "message": "Quais contratos estão ativos?",
                "use_ai": True,
            },
        )
        assert (
            result.status_code == 200 and result.json()["intent"] == "CONTRACT_STATUS"
        )
        denied = c.post(
            "/api/v1/chat/messages",
            headers=world["other_shipper"]["headers"],
            json={**payload, "use_ai": True},
        )
        assert denied.status_code == 403
        external.assert_not_called()


def test_ai_request_has_no_tenant_history_tools_or_storage():
    with (
        patch(
            "app.services.chat_ai.get_settings",
            return_value=configured(),
        ),
        patch("app.services.chat_ai.httpx.Client") as client,
    ):
        response = client.return_value.__enter__.return_value.post.return_value
        response.json.return_value = {
            "choices": [
                {
                    "finish_reason": "stop",
                    "message": {
                        "role": "assistant",
                        "content": "Orientação geral.",
                        "reasoning": "private-reasoning-not-for-display",
                    },
                }
            ]
        }
        result = chat_ai.guidance(uuid4(), "Explique logística reversa")
        assert result["intent"] == "AI_GUIDANCE"
        args = client.return_value.__enter__.return_value.post.call_args.kwargs["json"]
        assert result["source"] == "GROQ"
        assert result["answer"] == "Orientação geral."
        assert args["model"] == "openai/gpt-oss-20b"
        assert args["max_completion_tokens"] == 1024
        assert args["messages"] == [
            {"role": "system", "content": chat_ai.INSTRUCTIONS},
            {"role": "user", "content": "Explique logística reversa"},
        ]
        assert args["include_reasoning"] is False
        assert not {"tools", "conversation", "metadata", "user", "store"} & args.keys()
        assert client.return_value.__enter__.return_value.post.call_args.args[0] == (
            "https://api.groq.com/openai/v1/chat/completions"
        )


def test_ai_unavailable_timeout_and_limit_are_safe():
    with patch(
        "app.services.chat_ai.get_settings", return_value=Settings(_env_file=None)
    ):
        assert chat_ai.guidance(uuid4(), "Dúvida")["intent"] == "AI_UNAVAILABLE"
    with (
        patch("app.services.chat_ai.get_settings", return_value=configured()),
        patch(
            "app.services.chat_ai.httpx.Client",
            side_effect=httpx.ReadTimeout("secret-provider-detail"),
        ),
    ):
        result = chat_ai.guidance(uuid4(), "Dúvida")
        assert "secret-provider-detail" not in result["answer"]
        assert result["intent"] == "AI_UNAVAILABLE"
    user = uuid4()
    settings = configured(groq_requests_per_minute=1)
    chat_ai.reserve(user, settings)
    with pytest.raises(HTTPException) as error:
        chat_ai.reserve(user, settings)
    assert error.value.status_code == 429


@pytest.mark.parametrize("status", [401, 403, 429, 500])
def test_groq_failure_has_no_paid_fallback_or_secret_leak(status, caplog):
    with (
        patch("app.services.chat_ai.get_settings", return_value=configured()),
        patch("app.services.chat_ai.httpx.Client") as client,
    ):
        post = client.return_value.__enter__.return_value.post
        post.return_value = httpx.Response(
            status,
            json={"error": "secret-detail"},
            request=httpx.Request(
                "POST", "https://api.groq.com/openai/v1/chat/completions"
            ),
        )
        result = chat_ai.guidance(uuid4(), "Pergunta geral")
        assert result["intent"] == "AI_UNAVAILABLE"
        assert post.call_count == 1
        assert "secret-detail" not in result["answer"] + caplog.text
        assert "test-placeholder" not in caplog.text
        if status == 429:
            assert "limite" in result["answer"]


@pytest.mark.parametrize(
    "choices",
    [
        [],
        [
            {
                "finish_reason": "length",
                "message": {"role": "assistant", "content": "Resposta incompleta"},
            }
        ],
        [{"finish_reason": "stop", "message": {"role": "assistant", "content": None}}],
    ],
)
def test_groq_incomplete_response_falls_back(choices):
    with (
        patch("app.services.chat_ai.get_settings", return_value=configured()),
        patch("app.services.chat_ai.httpx.Client") as client,
    ):
        response = client.return_value.__enter__.return_value.post.return_value
        response.json.return_value = {"choices": choices}
        assert chat_ai.guidance(uuid4(), "Pergunta")["intent"] == "AI_UNAVAILABLE"


def test_openai_key_does_not_enable_paid_fallback():
    with (
        patch(
            "app.services.chat_ai.get_settings",
            return_value=Settings(
                _env_file=None, openai_api_key="legacy-secret", openai_model="legacy"
            ),
        ),
        patch("app.services.chat_ai.httpx.Client") as client,
    ):
        assert chat_ai.guidance(uuid4(), "Pergunta")["intent"] == "AI_UNAVAILABLE"
        client.assert_not_called()


def test_interpreted_query_reuses_authorized_services(world):
    c = world["client"]
    shipper = world["shipper"]
    payload = {
        "company_id": shipper["company_id"],
        "branch_id": shipper["branch_id"],
        "message": "Como estão meus acordos vigentes?",
        "use_ai": True,
    }
    with patch(
        "app.services.chat_ai.guidance",
        return_value=chat_ai.reply(
            "AI_GUIDANCE", '{"query":"CONTRACTS_ACTIVE","answer":""}'
        ),
    ) as provider:
        r = c.post("/api/v1/chat/messages", headers=shipper["headers"], json=payload)
        assert r.status_code == 200
        assert r.json()["intent"] == "CONTRACT_STATUS"
        assert r.json()["source"] == "PROA"
        assert r.json()["items"] == []
        assert provider.call_args.args[1] == payload["message"]
        assert "company_id" not in str(provider.call_args)
        provider.reset_mock()
        r = c.post(
            "/api/v1/chat/messages",
            headers=world["other_shipper"]["headers"],
            json=payload,
        )
        assert r.status_code == 403
        provider.assert_not_called()


def test_model_cannot_grant_carrier_shipper_permissions(world):
    carrier = world["carrier"]
    with patch(
        "app.services.chat_ai.guidance",
        return_value=chat_ai.reply(
            "AI_GUIDANCE", '{"query":"DEMANDS_OPEN","answer":""}'
        ),
    ):
        r = world["client"].post(
            "/api/v1/chat/messages",
            headers=carrier["headers"],
            json={
                "company_id": carrier["company_id"],
                "branch_id": carrier["branch_id"],
                "message": "Liste necessidades de frete privadas",
                "use_ai": True,
            },
        )
        assert r.status_code == 200
        assert "não tem acesso" in r.json()["answer"]
        assert r.json()["items"] == []


@pytest.mark.parametrize(
    "plan",
    [
        '{"query":"DELETE_ALL","answer":""}',
        '{"query":"CONTRACTS_ACTIVE","answer":"","company_id":"other"}',
        '{"query":[],"answer":""}',
        "[]",
        "invalid",
    ],
)
def test_invalid_model_plan_never_executes_query(plan):
    from app.services.chat_routing import interpret

    with patch(
        "app.services.chat_ai.guidance", return_value=chat_ai.reply("AI_GUIDANCE", plan)
    ):
        query, result = interpret(uuid4(), "Dúvida")
        assert query is None
        assert result["intent"] == "UNKNOWN"


def test_financial_summary_uses_real_scoped_analytics(world):
    shipper = world["shipper"]
    r = world["client"].post(
        "/api/v1/chat/messages",
        headers=shipper["headers"],
        json={
            "company_id": shipper["company_id"],
            "branch_id": shipper["branch_id"],
            "message": "Resumo financeiro deste mês",
        },
    )
    assert r.status_code == 200
    assert r.json()["intent"] == "FINANCIAL_SUMMARY"
    assert "R$ 0,00" in r.json()["answer"]
    assert "não representam pagamentos" in r.json()["answer"]


def test_invoice_explanation_is_local_and_scoped(world):
    from test_audits import run, submitted_invoice

    invoice = submitted_invoice(world)
    assert run(world, invoice).status_code == 200
    question = f"Por que a fatura {invoice['invoice_number']} está divergente?"
    with patch("app.services.chat_ai.guidance") as external:
        for role in ["shipper", "carrier", "other_shipper", "other_carrier"]:
            actor = world[role]
            r = world["client"].post(
                "/api/v1/chat/messages",
                headers=actor["headers"],
                json={
                    "company_id": actor["company_id"],
                    "branch_id": actor["branch_id"],
                    "message": question,
                    "use_ai": True,
                },
            )
            assert r.status_code == 200
            result = r.json()
            if role.startswith("other"):
                assert result["items"] == [] and result["links"] == []
            elif role == "shipper":
                assert result["items"]
                assert any("/audits/" in link["to"] for link in result["links"])
            else:
                assert result["items"] == []
                assert not any("/audits/" in link["to"] for link in result["links"])
        external.assert_not_called()


def test_ai_guidance_knows_the_user_profile_without_any_record(world):
    from app.services import chat_knowledge

    answer = '{"query":"GENERAL","answer":"Abra Oportunidades e use Enviar proposta."}'
    for role, own, other in [
        ("carrier", "TRANSPORTADORA", "EMBARCADOR"),
        ("shipper", "EMBARCADOR", "TRANSPORTADORA"),
    ]:
        actor = world[role]
        with patch(
            "app.services.chat_ai.guidance",
            return_value=chat_ai.reply("AI_GUIDANCE", answer),
        ) as provider:
            r = world["client"].post(
                "/api/v1/chat/messages",
                headers=actor["headers"],
                json={
                    "company_id": actor["company_id"],
                    "branch_id": actor["branch_id"],
                    "message": "Como envio uma proposta?",
                    "use_ai": True,
                },
            )
        assert r.status_code == 200 and r.json()["intent"] == "AI_GUIDANCE"
        sent = provider.call_args.kwargs["instructions"]
        assert f"Perfil do usuário: {own}" in sent
        assert f"Perfil do usuário: {other}" not in sent
        assert provider.call_args.args[1] == "Como envio uma proposta?"
        assert actor["company_id"] not in str(provider.call_args)
        assert chat_knowledge.SHARED in sent
        targets = [link["to"] for link in r.json()["links"]]
        if role == "carrier":
            assert targets == ["/carrier/opportunities", "/carrier/proposals"]
        else:
            # Shipper navigation never points to carrier screens.
            assert all(target.startswith("/app/") for target in targets)


@pytest.mark.parametrize(
    ("message", "accepted"),
    [
        ("Onde cadastro um armazém?", True),
        ("Qual a diferença entre piso ANTT e frete de mercado?", True),
        ("Como faço para abrir uma demanda?", True),
        ("O que é um CT-e?", True),
        ("Como aprovo minhas faturas?", True),
        ("Quantas faturas eu tenho vencidas?", False),
        ("Liste meus contratos", False),
        ("Quais pendências estão abertas na filial?", False),
        ("Tenho propostas recebidas hoje?", False),
    ],
)
def test_general_answers_only_for_how_to_questions(message, accepted):
    from app.services.chat_routing import interpret

    plan = '```json\n{"query":"GENERAL","answer":"Use o menu Faturas."}\n```'
    with patch(
        "app.services.chat_ai.guidance", return_value=chat_ai.reply("AI_GUIDANCE", plan)
    ):
        query, result = interpret(uuid4(), message)
    assert query is None
    assert result["intent"] == ("AI_GUIDANCE" if accepted else "UNKNOWN")
    if accepted:
        assert result["source"] == "GROQ" and result["answer"] == "Use o menu Faturas."


def test_how_to_question_still_validates_scope_before_ai(world):
    shipper = world["shipper"]
    with patch("app.services.chat_ai.guidance") as provider:
        r = world["client"].post(
            "/api/v1/chat/messages",
            headers=world["other_shipper"]["headers"],
            json={
                "company_id": shipper["company_id"],
                "branch_id": shipper["branch_id"],
                "message": "Como envio uma proposta?",
                "use_ai": True,
            },
        )
    assert r.status_code == 403
    provider.assert_not_called()


def test_open_invoice_value_is_summed_locally_for_each_side(world):
    from decimal import Decimal

    from test_audits import submitted_invoice

    from app.services.chat import money

    invoice = submitted_invoice(world)
    expected = money(Decimal(invoice["total_value"]))
    with patch("app.services.chat_ai.guidance") as provider:
        for role in ["shipper", "carrier"]:
            actor = world[role]
            r = world["client"].post(
                "/api/v1/chat/messages",
                headers=actor["headers"],
                json={
                    "company_id": actor["company_id"],
                    "branch_id": actor["branch_id"],
                    "message": "qual valor de fatura em aberto?",
                    "use_ai": True,
                },
            )
            assert r.status_code == 200, r.text
            result = r.json()
            assert result["intent"] == "INVOICE_TOTALS"
            assert result["answer"].startswith(f"{expected} em 1 fatura(s) em aberto")
            assert result["items"] == [{"metric": "Enviadas (1)", "value": expected}]
        provider.assert_not_called()
        # The listing now carries value and due date too.
        shipper = world["shipper"]
        listing = (
            world["client"]
            .post(
                "/api/v1/chat/messages",
                headers=shipper["headers"],
                json={
                    "company_id": shipper["company_id"],
                    "branch_id": shipper["branch_id"],
                    "message": "Quais faturas aguardam auditoria?",
                },
            )
            .json()
        )
        assert listing["items"][0]["total_value"] == expected
        assert listing["items"][0]["due_date"].count("/") == 2
        other = world["other_shipper"]
        r = world["client"].post(
            "/api/v1/chat/messages",
            headers=other["headers"],
            json={
                "company_id": other["company_id"],
                "branch_id": other["branch_id"],
                "message": "qual valor de fatura em aberto?",
            },
        )
        assert r.json()["answer"].startswith("Nenhuma fatura em aberto")
