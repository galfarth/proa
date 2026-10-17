"""Validated regulatory releases and immutable calculation evidence."""

from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    ForeignKey,
    ForeignKeyConstraint,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class AnttVersion(Record, Base):
    __tablename__ = "antt_versions"
    __table_args__ = (
        CheckConstraint(
            "effective_until IS NULL OR effective_until >= effective_from",
            name="ck_antt_validity",
        ),
        CheckConstraint(
            "confirmed_through >= effective_from", name="ck_antt_confirmation"
        ),
    )
    code: Mapped[str] = mapped_column(String(80), unique=True)
    regulation: Mapped[str] = mapped_column(String(250))
    act_type: Mapped[str] = mapped_column(String(30))
    act_number: Mapped[str] = mapped_column(String(30))
    publication_date: Mapped[date] = mapped_column(Date)
    effective_from: Mapped[date] = mapped_column(Date, unique=True)
    effective_until: Mapped[date | None] = mapped_column(Date)
    confirmed_through: Mapped[date] = mapped_column(Date)
    currency: Mapped[str] = mapped_column(String(3), default="BRL")
    source: Mapped[str] = mapped_column(Text)
    source_sha256: Mapped[str] = mapped_column(String(64))
    coefficients_sha256: Mapped[str] = mapped_column(String(64))
    evidence: Mapped[dict] = mapped_column(JSON)
    diesel_reference_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))


class AnttCoefficient(Record, Base):
    __tablename__ = "antt_coefficients"
    __table_args__ = (
        UniqueConstraint(
            "version_id",
            "category",
            "cargo_type",
            "axle_count",
            name="uq_antt_coefficient",
        ),
        CheckConstraint("category IN ('A','B','C','D')", name="ck_antt_category"),
        CheckConstraint(
            "ccd > 0 AND cc >= 0 AND axle_count > 0", name="ck_antt_values"
        ),
    )
    version_id: Mapped[UUID] = mapped_column(ForeignKey("antt_versions.id"), index=True)
    category: Mapped[str] = mapped_column(String(1))
    cargo_type: Mapped[str] = mapped_column(String(100))
    axle_count: Mapped[int]
    ccd: Mapped[Decimal] = mapped_column(Numeric(14, 4))
    cc: Mapped[Decimal] = mapped_column(Numeric(14, 2))


class AnttCalculation(Record, Base):
    __tablename__ = "antt_calculations"
    __table_args__ = (
        ForeignKeyConstraint(
            ["branch_id", "company_id"],
            ["branches.id", "branches.company_id"],
            name="fk_antt_calculation_branch",
        ),
    )
    version_id: Mapped[UUID] = mapped_column(ForeignKey("antt_versions.id"))
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    branch_id: Mapped[UUID]
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    snapshot: Mapped[dict] = mapped_column(JSON)
