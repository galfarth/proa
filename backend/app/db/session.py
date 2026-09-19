from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session

from app.core.config import get_settings


def get_database_url() -> URL:
    configured = get_settings().database_url
    if configured is None:
        raise RuntimeError("Configure DATABASE_URL before using the database.")
    url = make_url(configured.get_secret_value())
    if url.drivername in {"postgres", "postgresql"}:
        url = url.set(drivername="postgresql+psycopg")
    if url.drivername != "postgresql+psycopg":
        raise ValueError("DATABASE_URL must use PostgreSQL with psycopg 3.")
    return url


@lru_cache
def get_engine() -> Engine:
    return create_engine(get_database_url(), pool_pre_ping=True)


def get_db_session() -> Generator[Session, None, None]:
    # Services own commits/transactions; closing rolls back unfinished work.
    with Session(get_engine(), expire_on_commit=False) as session:
        yield session
