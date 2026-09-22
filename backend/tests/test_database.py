import pytest

from app.core.config import Settings, get_settings
from app.db.session import get_database_url, get_engine


@pytest.fixture(autouse=True)
def isolated_database_config(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setitem(Settings.model_config, "env_file", None)
    get_settings.cache_clear()
    get_engine.cache_clear()
    yield
    if get_engine.cache_info().currsize:
        get_engine().dispose()
    get_engine.cache_clear()
    get_settings.cache_clear()


def test_missing_database_url_fails_only_when_database_is_requested():
    assert Settings(_env_file=None).database_url is None
    with pytest.raises(RuntimeError, match="Configure DATABASE_URL"):
        get_engine()


def test_postgres_url_uses_psycopg_without_connecting(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://localhost/proa")
    assert get_database_url().drivername == "postgresql+psycopg"
    assert get_engine().dialect.driver == "psycopg"


def test_non_postgres_database_is_rejected(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    with pytest.raises(ValueError, match="PostgreSQL"):
        get_database_url()
