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
