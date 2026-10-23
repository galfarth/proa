from alembic import context
from sqlalchemy import create_engine, pool

from app.db.base import Base
from app.db.session import get_database_url
from app.models import company, master_data, operational_registry, quotation  # noqa: F401
from app.models.commercial_code import CatalogCodeSequence  # noqa: F401
from app.models.user_profile import UserProfile  # noqa: F401

# Import future model modules here before autogenerate to populate metadata.
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=get_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(get_database_url(), poolclass=pool.NullPool)
    try:
        with engine.connect() as connection:
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                compare_type=True,
            )
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
