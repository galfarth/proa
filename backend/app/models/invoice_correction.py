from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class InvoiceCorrection(Record, Base):
    __tablename__ = "invoice_corrections"
    __table_args__ = (
        Index(
            "uq_invoice_open_correction",
            "invoice_id",
            unique=True,
            postgresql_where=text("resubmitted_at IS NULL"),
            sqlite_where=text("resubmitted_at IS NULL"),
        ),
    )
    invoice_id: Mapped[UUID] = mapped_column(ForeignKey("invoices.id"), index=True)
    returned_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    reason: Mapped[str] = mapped_column(Text)
    snapshot: Mapped[dict] = mapped_column(JSON().with_variant(JSONB(), "postgresql"))
    resubmitted_by: Mapped[UUID | None] = mapped_column(ForeignKey("user_profiles.id"))
    resubmitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
