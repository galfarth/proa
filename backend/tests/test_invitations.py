# ruff: noqa: F811
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_administration import admin
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401

from app.core.config import get_settings
from app.models.company import CompanyMembership
from app.models.invitation import AccountInvitation
from app.models.user_profile import UserProfile
from app.services import invitations


@pytest.fixture
def invitation_setup(world, identity, monkeypatch):  # noqa: F811
    _, headers = admin(world, identity)
    monkeypatch.setattr(
        get_settings(), "supabase_service_role_key", SecretStr("test-only")
    )
    subject = uuid4()
    monkeypatch.setattr(invitations, "send_email", lambda *args: subject)
    body = dict(
        email="new@example.test",
        display_name="Nova conta",
        profile_type="CARRIER",
        company_id=world["carrier"]["company_id"],
    )
    return world["client"], headers, subject, body


def test_invite_acceptance_is_bound_to_identity_and_company(
    invitation_setup, world, identity
):  # noqa: F811
    c, headers, subject, body = invitation_setup
    for role in ("shipper", "carrier"):
        assert (
            c.post(
                "/api/v1/admin/invitations", headers=world[role]["headers"], json=body
            ).status_code
            == 403
        )
    response = c.post("/api/v1/admin/invitations", headers=headers, json=body)
    assert response.status_code == 201, response.text
    invitation_id = response.json()["id"]
    path = f"/api/v1/auth/invitations/{invitation_id}/accept"
    assert c.post(path, headers=world["carrier"]["headers"]).status_code == 403
    assert (
        c.post("/api/v1/admin/invitations", headers=headers, json=body).status_code
        == 409
    )
    with Session(world["engine"]) as db:
        assert not db.scalar(
            select(UserProfile).where(UserProfile.auth_user_id == subject)
        )
    new_headers = {"Authorization": "Bearer " + identity(subject)}
    assert c.post(path, headers=new_headers).status_code == 200
    assert c.post(path, headers=new_headers).status_code == 200
    with Session(world["engine"]) as db:
        profile = db.scalar(
            select(UserProfile).where(UserProfile.auth_user_id == subject)
        )
        links = db.scalars(
            select(CompanyMembership).where(
                CompanyMembership.user_profile_id == profile.id
            )
        ).all()
        assert len(links) == 1
        assert str(links[0].company_id) == body["company_id"]
        assert profile.profile_type == "CARRIER"
    assert (
        c.get(
            f"/api/v1/companies/{world['other_carrier']['company_id']}",
            headers=new_headers,
        ).status_code
        == 403
    )
    assert (
        c.post(
            f"/api/v1/admin/invitations/{invitation_id}/revoke", headers=headers
        ).status_code
        == 409
    )


@pytest.mark.parametrize("change", ["profile", "company", "branch", "existing"])
def test_invite_invalid_scope(invitation_setup, world, change):  # noqa: F811
    c, headers, _, body = invitation_setup
    if change == "profile":
        body["profile_type"] = "ADMIN"
    if change == "company":
        body["company_id"] = world["shipper"]["company_id"]
    if change == "branch":
        body["branch_id"] = world["shipper"]["branch_id"]
    if change == "existing":
        with Session(world["engine"]) as db:
            body["email"] = db.scalar(select(UserProfile.email))
    assert c.post(
        "/api/v1/admin/invitations", headers=headers, json=body
    ).status_code == (409 if change == "existing" else 422)


@pytest.mark.parametrize("reason", ["expired", "revoked", "failed"])
def test_invite_cannot_activate_invalid_state(
    invitation_setup, world, identity, reason, monkeypatch
):  # noqa: F811
    c, headers, subject, body = invitation_setup
    if reason == "failed":

        def fail(*args):
            raise HTTPException(502, "Provider unavailable")

        monkeypatch.setattr(invitations, "send_email", fail)
    response = c.post("/api/v1/admin/invitations", headers=headers, json=body)
    assert response.status_code == (502 if reason == "failed" else 201)
    with Session(world["engine"]) as db:
        row = db.scalar(select(AccountInvitation))
        iid = row.id
        if reason == "expired":
            row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
            db.commit()
        if reason == "failed":
            assert row.failure_code == "PROVIDER_502"
    if reason == "revoked":
        assert (
            c.post(
                f"/api/v1/admin/invitations/{iid}/revoke", headers=headers
            ).status_code
            == 200
        )
    assert c.post(
        f"/api/v1/auth/invitations/{iid}/accept",
        headers={"Authorization": "Bearer " + identity(subject)},
    ).status_code in (403, 409)
    with Session(world["engine"]) as db:
        assert not db.scalar(
            select(UserProfile).where(UserProfile.auth_user_id == subject)
        )
