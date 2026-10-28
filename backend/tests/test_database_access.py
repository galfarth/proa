"""Opt-in real Postgres privilege regression; never selects private row data."""

import os

import pytest
from sqlalchemy import text

from app.db.session import get_engine


@pytest.mark.skipif(
    os.getenv("PROA_TEST_REMOTE") != "1", reason="Explicit remote opt-in"
)
def test_all_public_tables_deny_direct_clients():
    with get_engine().connect() as connection:
        rows = connection.execute(
            text("""
            select c.relname, c.relrowsecurity,
                   has_table_privilege('anon', c.oid, 'SELECT'),
                   has_table_privilege('authenticated', c.oid, 'SELECT'),
                   has_table_privilege('anon', c.oid, 'INSERT,UPDATE,DELETE'),
                   has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE')
            from pg_class c join pg_namespace n on n.oid=c.relnamespace
            where n.nspname='public' and c.relkind='r'
        """)
        ).all()
        assert len(rows) >= 45
        for name, rls, *privileges in rows:
            assert rls, name
            assert not any(privileges), name
