from datetime import date, datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.commercial_code import automatic
from app.models.company import Record


class Issue(Record, Base):
    code: Mapped[str] = mapped_column(String(40), unique=True, default=automatic("PEN"))
    __tablename__ = "issues"
    __table_args__ = (
        CheckConstraint(
            "status IN ('OPEN','IN_PROGRESS','RESOLVED','CANCELLED')",
            name="ck_issue_status",
        ),
        CheckConstraint(
            "severity IN ('LOW','MEDIUM','HIGH','CRITICAL')", name="ck_issue_severity"
        ),
        CheckConstraint(
            "responsible_party IN ('SHIPPER','CARRIER')", name="ck_issue_party"
        ),
    )
    audit_item_id: Mapped[UUID] = mapped_column(
        ForeignKey("audit_items.id"), unique=True
    )
    responsible_party: Mapped[str] = mapped_column(String(7))
    responsible_id: Mapped[UUID | None] = mapped_column(ForeignKey("user_profiles.id"))
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    status: Mapped[str] = mapped_column(String(16), default="OPEN", index=True)
    severity: Mapped[str] = mapped_column(String(8), default="HIGH", index=True)
    due_date: Mapped[date | None] = mapped_column(Date)
    resolution: Mapped[str] = mapped_column(Text, default="")
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class IssueEvent(Record, Base):
    __tablename__ = "issue_events"
    issue_id: Mapped[UUID] = mapped_column(ForeignKey("issues.id"), index=True)
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    action: Mapped[str] = mapped_column(String(20))
    message: Mapped[str] = mapped_column(Text)
