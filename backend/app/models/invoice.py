from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class Invoice(Record, Base):
    __tablename__ = "invoices"
    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT','SUBMITTED','UNDER_AUDIT','APPROVED_FOR_PAYMENT',"
            "'DIVERGENT','PAID','CANCELLED')",
            name="ck_invoice_status",
        ),
        CheckConstraint("total_value > 0", name="ck_invoice_total"),
        CheckConstraint("due_date >= issue_date", name="ck_invoice_dates"),
        UniqueConstraint(
            "company_id",
            "carrier_company_id",
            "invoice_number",
            name="uq_invoice_number",
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    branch_id: Mapped[UUID] = mapped_column(ForeignKey("branches.id"), index=True)
    carrier_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    carrier_branch_id: Mapped[UUID] = mapped_column(
        ForeignKey("branches.id"), index=True
    )
    notes: Mapped[str] = mapped_column(Text, default="")
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    request_id: Mapped[UUID] = mapped_column(unique=True)
    invoice_number: Mapped[str] = mapped_column(String(40))
    issue_date: Mapped[date] = mapped_column(Date, index=True)
    due_date: Mapped[date] = mapped_column(Date, index=True)
    total_value: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    status: Mapped[str] = mapped_column(String(24), default="DRAFT", index=True)
    document_snapshot: Mapped[list] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql")
    )
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))


class InvoiceCte(Base):
    __tablename__ = "invoice_ctes"
    invoice_id: Mapped[UUID] = mapped_column(
        ForeignKey("invoices.id"), primary_key=True
    )
    cte_id: Mapped[UUID] = mapped_column(
        ForeignKey("ctes.id"), primary_key=True, unique=True
    )


class InvoiceSequence(Base):
    __tablename__ = "invoice_sequences"
    year: Mapped[int] = mapped_column(Integer, primary_key=True)
    value: Mapped[int] = mapped_column(Integer, nullable=False)
