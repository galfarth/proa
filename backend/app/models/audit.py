from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.commercial_code import automatic
from app.models.company import Record


class Audit(Record, Base):
    code: Mapped[str] = mapped_column(String(40), unique=True, default=automatic("AUD"))
    __tablename__ = "audits"
    __table_args__ = (
        Index("ix_audits_invoice_created", "invoice_id", "created_at", "id"),
        CheckConstraint(
            "status IN ('PENDING','UNDER_REVIEW','APPROVED','DIVERGENT')",
            name="ck_audit_status",
        ),
    )
    invoice_id: Mapped[UUID] = mapped_column(ForeignKey("invoices.id"), index=True)
    request_id: Mapped[UUID] = mapped_column(unique=True)
    status: Mapped[str] = mapped_column(String(16), default="PENDING", index=True)
    charged_value: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    expected_value: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    difference: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    responsible_id: Mapped[UUID] = mapped_column(
        ForeignKey("user_profiles.id"), index=True
    )
    approved_by: Mapped[UUID | None] = mapped_column(ForeignKey("user_profiles.id"))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    evidence: Mapped[dict] = mapped_column(JSON().with_variant(JSONB(), "postgresql"))


class AuditItem(Record, Base):
    __tablename__ = "audit_items"
    audit_id: Mapped[UUID] = mapped_column(ForeignKey("audits.id"), index=True)
    cte_id: Mapped[UUID | None] = mapped_column(ForeignKey("ctes.id"), index=True)
    rule: Mapped[str] = mapped_column(String(40), index=True)
    passed: Mapped[bool] = mapped_column(Boolean)
    blocking: Mapped[bool] = mapped_column(Boolean)
    description: Mapped[str] = mapped_column(Text)
    expected_value: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    actual_value: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
