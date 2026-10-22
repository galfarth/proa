from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import create_engine

from app.models.commercial_code import (
    CatalogCodeSequence,
    CommercialSequence,
    allocate,
    allocate_catalog_code,
)


def test_numbering_concurrency_years_prefixes_and_no_reuse(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'codes.db'}", connect_args={"timeout": 30}
    )
    CommercialSequence.__table__.create(engine)

    def issue(_):
        with engine.begin() as connection:
            return allocate(connection, "DEM", 2026)

    with ThreadPoolExecutor(max_workers=8) as pool:
        codes = list(pool.map(issue, range(40)))
    assert len(set(codes)) == 40
    assert sorted(codes) == [f"DEM-2026-{i:06d}" for i in range(1, 41)]
    with engine.begin() as connection:
        assert allocate(connection, "DEM", 2026) == "DEM-2026-000041"
        assert allocate(connection, "DEM", 2027) == "DEM-2027-000001"
        assert allocate(connection, "BID", 2026) == "BID-2026-000001"
        assert allocate(connection, "TRA", 0) == "TRA-000001"
    engine.dispose()


def test_transaction_rollback_does_not_publish_code(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'rollback.db'}")
    CommercialSequence.__table__.create(engine)
    with engine.connect() as connection:
        transaction = connection.begin()
        assert allocate(connection, "DEM", 2026) == "DEM-2026-000001"
        transaction.rollback()
    with engine.begin() as connection:
        # A rolled-back record was never issued. Committed records never reuse codes.
        assert allocate(connection, "DEM", 2026) == "DEM-2026-000001"
    engine.dispose()


def test_catalog_codes_are_atomic_and_scoped_by_company(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'catalog-codes.db'}", connect_args={"timeout": 30}
    )
    CatalogCodeSequence.__table__.create(engine)

    def issue(_):
        with engine.begin() as connection:
            return allocate_catalog_code(connection, "LOC", "company-a")

    with ThreadPoolExecutor(max_workers=8) as pool:
        codes = list(pool.map(issue, range(40)))
    assert len(set(codes)) == 40
    assert sorted(codes) == [f"LOC-{i:06d}" for i in range(1, 41)]
    with engine.begin() as connection:
        assert allocate_catalog_code(connection, "LOC", "company-b") == "LOC-000001"
        assert allocate_catalog_code(connection, "LOC", "company-a") == "LOC-000041"
        assert allocate_catalog_code(connection, "PRD", "company-a") == "PRD-000001"

    with engine.connect() as connection:
        transaction = connection.begin()
        assert allocate_catalog_code(connection, "ROT", "company-a") == "ROT-000001"
        transaction.rollback()
    with engine.begin() as connection:
        assert allocate_catalog_code(connection, "ROT", "company-a") == "ROT-000001"
    engine.dispose()
