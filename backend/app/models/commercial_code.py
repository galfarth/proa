"""Commercial numbering, independent of internal UUIDs."""

from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import BigInteger, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CommercialSequence(Base):
    __tablename__ = "commercial_sequences"
    prefix: Mapped[str] = mapped_column(String(8), primary_key=True)
    year: Mapped[int] = mapped_column(Integer, primary_key=True)
    value: Mapped[int] = mapped_column(BigInteger, nullable=False)


class CatalogCodeSequence(Base):
    """Atomic per-catalog/per-company counters for internal master-data codes."""

    __tablename__ = "catalog_code_sequences"
    prefix: Mapped[str] = mapped_column(String(8), primary_key=True)
    scope_key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[int] = mapped_column(BigInteger, nullable=False)


def allocate(connection, prefix, year=None):
    if year is None:
        year = datetime.now(ZoneInfo("America/Sao_Paulo")).year
    if connection.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    stmt = insert(CommercialSequence).values(prefix=prefix, year=year, value=1)
    value = connection.scalar(
        stmt.on_conflict_do_update(
            index_elements=[CommercialSequence.prefix, CommercialSequence.year],
            set_={"value": CommercialSequence.value + 1},
        ).returning(CommercialSequence.value)
    )
    return f"{prefix}-{year}-{value:06d}" if year else f"{prefix}-{value:06d}"


def automatic(prefix):
    def default(context):
        return allocate(context.connection, prefix)

    return default


def company_code(context):
    prefix = (
        "TRA"
        if context.get_current_parameters()["company_type"] == "CARRIER"
        else "EMP"
    )
    return allocate(context.connection, prefix, year=0)


def allocate_catalog_code(connection, prefix, scope_key="GLOBAL"):
    """Allocate a rollback-safe code with one atomic database UPSERT."""
    if connection.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    stmt = insert(CatalogCodeSequence).values(
        prefix=prefix, scope_key=str(scope_key), value=1
    )
    value = connection.scalar(
        stmt.on_conflict_do_update(
            index_elements=[CatalogCodeSequence.prefix, CatalogCodeSequence.scope_key],
            set_={"value": CatalogCodeSequence.value + 1},
        ).returning(CatalogCodeSequence.value)
    )
    return f"{prefix}-{value:06d}"


def branch_code(context):
    company_id = context.get_current_parameters()["company_id"]
    return allocate_catalog_code(context.connection, "FIL", str(company_id))
