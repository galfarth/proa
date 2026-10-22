from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.commercial_code import branch_code, company_code


class Record:
    id: Mapped[UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid4, server_default=text("gen_random_uuid()")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Company(Record, Base):
    code: Mapped[str] = mapped_column(String(40), unique=True, default=company_code)
    __tablename__ = "companies"
    __table_args__ = (
        CheckConstraint(
            "company_type IN ('SHIPPER','CARRIER')", name="ck_company_type"
        ),
    )
    company_type: Mapped[str] = mapped_column(String(7))
    legal_name: Mapped[str] = mapped_column(String(200))
    trade_name: Mapped[str] = mapped_column(String(160))
    tax_id: Mapped[str | None] = mapped_column(String(20), unique=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )


class Branch(Record, Base):
    __tablename__ = "branches"
    __table_args__ = (
        UniqueConstraint("id", "company_id", name="uq_branch_company"),
        UniqueConstraint("company_id", "code", name="uq_branches_company_code"),
    )
    code: Mapped[str] = mapped_column(String(40), default=branch_code)
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    tax_id: Mapped[str | None] = mapped_column(String(20), unique=True)
    city: Mapped[str] = mapped_column(String(120))
    state: Mapped[str] = mapped_column(String(2))
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )


class CompanyMembership(Record, Base):
    __tablename__ = "company_memberships"
    __table_args__ = (
        ForeignKeyConstraint(
            ["branch_id", "company_id"],
            ["branches.id", "branches.company_id"],
            name="fk_membership_branch_company",
        ),
        UniqueConstraint(
            "user_profile_id", "company_id", "branch_id", name="uq_membership_branch"
        ),
        Index(
            "uq_membership_whole_company",
            "user_profile_id",
            "company_id",
            unique=True,
            postgresql_where=text("branch_id IS NULL"),
            sqlite_where=text("branch_id IS NULL"),
        ),
    )
    user_profile_id: Mapped[UUID] = mapped_column(
        ForeignKey("user_profiles.id"), index=True
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    branch_id: Mapped[UUID | None] = mapped_column(Uuid, index=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )
