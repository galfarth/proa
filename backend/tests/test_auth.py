import json
import time
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends
from fastapi.testclient import TestClient
from jwt import PyJWKClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.dependencies.auth import require_profile_types
from app.core.config import Settings, get_settings
from app.core.jwt import get_jwt_verifier
from app.db.base import Base
from app.db.session import get_db_session
from app.main import create_app
from app.models.user_profile import ProfileType, UserProfile

ISSUER_BASE = "https://auth.example.test"


@pytest.fixture
def identity(monkeypatch):
    key = ec.generate_private_key(ec.SECP256R1())
    jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(key.public_key()))
    jwk.update(kid="test-key", alg="ES256", use="sig")
    monkeypatch.setattr(PyJWKClient, "fetch_data", lambda self: {"keys": [jwk]})
    get_jwt_verifier.cache_clear()

    def sign(subject, **overrides):
        claims = {
            "sub": str(subject),
            "iss": ISSUER_BASE + "/auth/v1",
            "aud": "authenticated",
            "role": "authenticated",
            "iat": int(time.time()),
            "exp": int(time.time()) + 300,
        }
        claims.update(overrides)
        return jwt.encode(claims, key, algorithm="ES256", headers={"kid": "test-key"})

    yield sign
    get_jwt_verifier.cache_clear()


@pytest.fixture
def app_db(identity):
    # Isolated in-memory database; never reads or writes the hosted database.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    settings = Settings(_env_file=None, supabase_url=ISSUER_BASE)
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings

    def session():
        with Session(engine) as database:
            yield database

    app.dependency_overrides[get_db_session] = session

    @app.get(
        "/test/shipper",
        dependencies=[Depends(require_profile_types(ProfileType.SHIPPER))],
    )
    def shipper_only():
        return {"ok": True}

    with TestClient(app) as client:
        yield client, engine
    engine.dispose()


def insert_profile(engine, profile_type=ProfileType.SHIPPER, active=True):
    subject = uuid4()
    with Session(engine) as session:
        session.add(
            UserProfile(
                auth_user_id=subject,
                email="test@example.test",
                display_name="Test",
                profile_type=profile_type,
                is_active=active,
            )
        )
        session.commit()
    return subject


def test_all_business_operations_deny_anonymous_requests_before_queries(app_db):
    import re

    from sqlalchemy import event

    client, engine = app_db
    queries = []

    def record_query(*args):
        queries.append(True)

    event.listen(engine, "before_cursor_execute", record_query)
    operations = 0
    try:
        for path, methods in client.app.openapi()["paths"].items():
            if path in {"/api/v1/health", "/api/v1/ready"}:
                continue
            url = re.sub(r"\{[^}]+\}", "00000000-0000-0000-0000-000000000001", path)
            for method in methods:
                if method not in {"get", "post", "patch", "put", "delete"}:
                    continue
                response = client.request(method, url, follow_redirects=False)
                assert response.status_code == 401, f"{method.upper()} {path}"
                operations += 1
    finally:
        event.remove(engine, "before_cursor_execute", record_query)
    assert operations >= 140
    assert not queries


@pytest.mark.parametrize("profile_type", list(ProfileType))
def test_me_returns_server_profile(app_db, identity, profile_type):
    client, engine = app_db
    subject = insert_profile(engine, profile_type)
    # A forged role in user metadata must never control application authorization.
    token = identity(subject, user_metadata={"profile_type": "ADMIN"})
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer " + token, "X-Profile-Type": "ADMIN"},
    )
    assert response.status_code == 200
    assert response.json()["auth_user_id"] == str(subject)
    assert response.json()["profile_type"] == profile_type
    assert response.headers["cache-control"] == "no-store"


def test_profile_is_selected_only_by_subject(app_db, identity):
    client, engine = app_db
    insert_profile(engine)
    response = client.get(
        "/api/v1/auth/me",
        headers={
            "Authorization": "Bearer " + identity(uuid4(), email="test@example.test")
        },
    )
    assert response.status_code == 403


def test_inactive_profile_is_denied(app_db, identity):
    client, engine = app_db
    subject = insert_profile(engine, active=False)
    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer " + identity(subject)}
    )
    assert response.status_code == 403
    assert "inativo" in response.json()["detail"]


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": 1},
        {"iss": "https://other.example.test/auth/v1"},
        {"aud": "other"},
        {"role": "service_role"},
        {"sub": "invalid-uuid"},
        {"iat": int(time.time()) + 3600},
    ],
)
def test_rejects_invalid_claims(app_db, identity, overrides):
    client, engine = app_db
    subject = insert_profile(engine)
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer " + identity(subject, **overrides)},
    )
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize("authorization", [None, "Basic invalid", "Bearer invalid"])
def test_requires_bearer_token(app_db, authorization):
    client, _ = app_db
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": authorization} if authorization else {},
    )
    assert response.status_code == 401


def test_invalid_signature_and_algorithm_are_denied(app_db, identity):
    client, engine = app_db
    subject = insert_profile(engine)
    valid = identity(subject)
    claims = jwt.decode(valid, options={"verify_signature": False})
    other_key = ec.generate_private_key(ec.SECP256R1())
    bad_signature = jwt.encode(
        claims, other_key, algorithm="ES256", headers={"kid": "test-key"}
    )
    symmetric = jwt.encode(
        claims,
        "test-only-secret-with-at-least-32-chars",
        algorithm="HS256",
        headers={"kid": "test-key"},
    )
    for token in [bad_signature, symmetric]:
        assert (
            client.get(
                "/api/v1/auth/me", headers={"Authorization": "Bearer " + token}
            ).status_code
            == 401
        )


def test_unknown_key_and_missing_required_claim_are_denied(app_db, identity):
    client, engine = app_db
    subject = insert_profile(engine)
    claims = jwt.decode(identity(subject), options={"verify_signature": False})
    del claims["exp"]
    key = ec.generate_private_key(ec.SECP256R1())
    token = jwt.encode(claims, key, algorithm="ES256", headers={"kid": "unknown"})
    assert (
        client.get(
            "/api/v1/auth/me", headers={"Authorization": "Bearer " + token}
        ).status_code
        == 401
    )


def test_jwks_network_failure_returns_503(app_db, identity, monkeypatch):
    from jwt.exceptions import PyJWKClientConnectionError

    def unavailable(self):
        raise PyJWKClientConnectionError("test failure")

    monkeypatch.setattr(PyJWKClient, "fetch_data", unavailable)
    client, engine = app_db
    subject = insert_profile(engine)
    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer " + identity(subject)}
    )
    assert response.status_code == 503
    assert "test failure" not in response.text


def test_shipper_carrier_server_isolation(app_db, identity):
    client, engine = app_db
    for kind, expected in [(ProfileType.SHIPPER, 200), (ProfileType.CARRIER, 403)]:
        subject = insert_profile(engine, kind)
        response = client.get(
            "/test/shipper", headers={"Authorization": "Bearer " + identity(subject)}
        )
        assert response.status_code == expected


def test_profile_activation_is_checked_on_each_request(app_db, identity):
    client, engine = app_db
    subject = insert_profile(engine)
    headers = {"Authorization": "Bearer " + identity(subject)}
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200
    with Session(engine) as session:
        from sqlalchemy import update

        session.execute(
            update(UserProfile)
            .where(UserProfile.auth_user_id == subject)
            .values(is_active=False)
        )
        session.commit()
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 403


def test_profile_database_failure_logs_only_error_type(
    app_db, identity, monkeypatch, caplog
):
    from sqlalchemy.exc import SQLAlchemyError

    from app.api.dependencies import auth

    client, engine = app_db
    subject = insert_profile(engine)
    private_message = "sensitive-connection-parameters-must-not-be-logged"

    def unavailable(*args):
        raise SQLAlchemyError(private_message)

    monkeypatch.setattr(auth, "find_by_auth_user_id", unavailable)
    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer " + identity(subject)}
    )
    assert response.status_code == 503
    assert response.json()["detail"] == "Não foi possível consultar o perfil."
    assert "SQLAlchemyError" in caplog.text
    assert private_message not in caplog.text
    assert private_message not in response.text
