from uuid import UUID

from sqlalchemy import JSON, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class CteImport(Record, Base):
    __tablename__ = "cte_imports"
    __table_args__ = (
        UniqueConstraint(
            "carrier_company_id", "content_hash", name="uq_cte_import_content"
        ),
    )
    carrier_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    carrier_branch_id: Mapped[UUID] = mapped_column(
        ForeignKey("branches.id"), index=True
    )
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    cte_id: Mapped[UUID | None] = mapped_column(ForeignKey("ctes.id"))
    filename: Mapped[str] = mapped_column(String(240))
    source: Mapped[str] = mapped_column(String(10))
    content_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(24), default="PENDING_ASSOCIATION")
    error: Mapped[str] = mapped_column(Text, default="")
    xml: Mapped[str] = mapped_column(Text)
    parsed: Mapped[dict] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"), default=dict
    )
