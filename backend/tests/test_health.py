import httpx
import pytest

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_health_without_external_services():
    settings = Settings(_env_file=None, database_url=None, api_v1_prefix="/api/v1")
    transport = httpx.ASGITransport(app=create_app(settings))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "proa-api"}


@pytest.mark.anyio
async def test_configured_api_prefix():
    settings = Settings(_env_file=None, api_v1_prefix="/api/test")
    transport = httpx.ASGITransport(app=create_app(settings))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        assert (await client.get("/api/test/health")).status_code == 200
        assert (await client.get("/api/v1/health")).status_code == 404


@pytest.mark.anyio
async def test_readiness_checks_database_read_only_and_real_persisted_model(
    monkeypatch,
):
    from sqlalchemy import create_engine, event
    from sqlalchemy.pool import StaticPool

    from app.services import readiness

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    statements = []
    event.listen(
        engine,
        "before_cursor_execute",
        lambda conn, cursor, sql, *args: statements.append(sql),
    )
    monkeypatch.setattr(readiness, "get_engine", lambda: engine)
    transport = httpx.ASGITransport(app=create_app(Settings(_env_file=None)))
    try:
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            response = await client.get("/api/v1/ready")
        assert response.status_code == 200
        assert response.json() == {"status": "ready", "service": "proa-api"}
        assert statements == ["SELECT 1"]
    finally:
        engine.dispose()


@pytest.mark.anyio
async def test_readiness_failure_does_not_disclose_credentials(monkeypatch, caplog):
    from app.services import readiness

    def unavailable():
        raise RuntimeError("postgresql://user:private-database-password@host/database")

    monkeypatch.setattr(readiness, "get_engine", unavailable)
    transport = httpx.ASGITransport(app=create_app(Settings(_env_file=None)))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/v1/ready")
        assert (await client.get("/api/v1/health")).status_code == 200
    assert response.status_code == 503
    assert response.json() == {"detail": "Serviço ainda não está pronto."}
    assert "private-database-password" not in response.text + caplog.text


@pytest.mark.anyio
async def test_readiness_fails_when_persisted_model_is_unavailable(monkeypatch):
    from sqlalchemy import create_engine
    from sqlalchemy.pool import StaticPool

    from app.services import readiness

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    monkeypatch.setattr(readiness, "get_engine", lambda: engine)

    def missing_model():
        raise FileNotFoundError("private/model-card.json")

    monkeypatch.setattr(readiness, "load_market_model", missing_model)
    transport = httpx.ASGITransport(app=create_app(Settings(_env_file=None)))
    try:
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            response = await client.get("/api/v1/ready")
        assert response.status_code == 503
        assert "model-card" not in response.text
    finally:
        engine.dispose()
