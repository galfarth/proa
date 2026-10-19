"""Provider contract tests; fake credentials, no email sent."""

from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException

from app.core.config import Settings
from app.services import invitations


@pytest.mark.parametrize(
    "variable,key,bearer",
    [
        ("supabase_secret_key", "sb_secret_test-only", False),
        ("supabase_service_role_key", "legacy-test-only", True),
        ("supabase_service_role_key", "sb_secret_test-only", False),
    ],
)
def test_admin_key_transport(monkeypatch, variable, key, bearer):
    settings = Settings(
        _env_file=None, supabase_url="https://project.supabase.co", **{variable: key}
    )
    monkeypatch.setattr(invitations, "get_settings", lambda: settings)
    subject, invitation_id = uuid4(), uuid4()

    def handle(request):
        assert request.headers["apikey"] == key
        assert ("authorization" in request.headers) == bearer
        if bearer:
            assert request.headers["authorization"] == f"Bearer {key}"
        assert request.url.params["redirect_to"] == (
            settings.invitation_redirect_url + f"?invitation_id={invitation_id}"
        )
        return httpx.Response(200, json={"id": str(subject)})

    client = httpx.Client(transport=httpx.MockTransport(handle))
    monkeypatch.setattr(invitations.httpx, "Client", lambda **kwargs: client)
    assert invitations.send_email("authorized@example.test", invitation_id) == subject


def test_secret_precedence_and_redaction():
    settings = Settings(
        _env_file=None,
        supabase_secret_key="sb_secret_test-only",
        supabase_service_role_key="legacy-test-only",
    )
    assert settings.supabase_admin_key == settings.supabase_secret_key
    assert "sb_secret_test-only" not in repr(settings)
    assert "legacy-test-only" not in repr(settings)


@pytest.mark.parametrize(
    "status,expected", [(401, 502), (422, 502), (429, 429), (500, 502)]
)
def test_provider_error_never_exposes_response(monkeypatch, status, expected):
    settings = Settings(
        _env_file=None,
        supabase_url="https://project.supabase.co",
        supabase_secret_key="sb_secret_test-only",
    )
    monkeypatch.setattr(invitations, "get_settings", lambda: settings)
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda request: httpx.Response(status, text="private-provider-details")
        )
    )
    monkeypatch.setattr(invitations.httpx, "Client", lambda **kwargs: client)
    with pytest.raises(HTTPException) as caught:
        invitations.send_email("authorized@example.test", uuid4())
    assert caught.value.status_code == expected
    assert "private-provider-details" not in str(caught.value.detail)
