from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class AccountInvitation(Record, Base):
    __tablename__ = "account_invitations"
    __table_args__ = (
        CheckConstraint(
            "profile_type IN ('SHIPPER','CARRIER')", name="ck_invitation_profile"
        ),
        CheckConstraint(
            "status IN ('PENDING','SENT','FAILED','ACCEPTED','REVOKED')",
            name="ck_invitation_status",
        ),
        ForeignKeyConstraint(
            ["branch_id", "company_id"],
            ["branches.id", "branches.company_id"],
            name="fk_invitation_branch_company",
        ),
        Index(
            "uq_invitation_open_email",
            "email",
            unique=True,
            postgresql_where=text("status IN ('PENDING','SENT')"),
            sqlite_where=text("status IN ('PENDING','SENT')"),
        ),
    )
    email: Mapped[str] = mapped_column(String(320))
    display_name: Mapped[str] = mapped_column(String(160))
    profile_type: Mapped[str] = mapped_column(String(7))
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))
    branch_id: Mapped[UUID | None] = mapped_column(Uuid)
    auth_user_id: Mapped[UUID | None] = mapped_column(Uuid)
    status: Mapped[str] = mapped_column(String(10), default="PENDING")
    failure_code: Mapped[str | None] = mapped_column(String(40))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
