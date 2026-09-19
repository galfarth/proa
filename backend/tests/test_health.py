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
