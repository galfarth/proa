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
        openai_api_key="test-placeholder",
        openai_model="configured-model",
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


@pytest.mark.parametrize("effort", [None, "none"])
def test_ai_request_has_no_tenant_history_tools_or_storage(effort):
    with (
        patch(
            "app.services.chat_ai.get_settings",
            return_value=configured(openai_reasoning_effort=effort),
        ),
        patch("app.services.chat_ai.httpx.Client") as client,
    ):
        response = client.return_value.__enter__.return_value.post.return_value
        response.json.return_value = {
            "status": "completed",
            "output": [
                {
                    "type": "message",
                    "role": "assistant",
                    "content": [{"type": "output_text", "text": "Orientação geral."}],
                }
            ],
        }
        result = chat_ai.guidance(uuid4(), "Explique logística reversa")
        assert result["intent"] == "AI_GUIDANCE"
        args = client.return_value.__enter__.return_value.post.call_args.kwargs["json"]
        assert args["store"] is False and args["max_output_tokens"] == 600
        assert args["input"] == "Explique logística reversa"
        assert args.get("reasoning") == ({"effort": effort} if effort else None)
        assert (
            not {"tools", "conversation", "previous_response_id", "metadata"}
            & args.keys()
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
    settings = configured(openai_requests_per_minute=1)
    chat_ai.reserve(user, settings)
    with pytest.raises(HTTPException) as error:
        chat_ai.reserve(user, settings)
    assert error.value.status_code == 429
