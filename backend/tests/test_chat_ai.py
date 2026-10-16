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
