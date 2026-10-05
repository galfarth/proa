from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import JSON, Boolean, CheckConstraint, Date, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class Cte(Record, Base):
    __tablename__ = "ctes"
    __table_args__ = (
        CheckConstraint("freight_value > 0 AND volume > 0", name="ck_cte_amounts"),
        CheckConstraint(
            "status IN ('REGISTERED','CANCELLED','SUBSTITUTED')",
            name="ck_cte_status",
        ),
        CheckConstraint(
            "validation_status IN ('PENDING','VALID','DIVERGENT')",
            name="ck_cte_validation",
        ),
    )
    imported_data: Mapped[dict | None] = mapped_column(JSON)
    access_key: Mapped[str | None] = mapped_column(String(44), unique=True)
    number: Mapped[str] = mapped_column(String(40))
    series: Mapped[str] = mapped_column(String(10), default="")
    carrier_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    shipper_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    contract_id: Mapped[UUID] = mapped_column(ForeignKey("contracts.id"), index=True)
    issue_date: Mapped[date] = mapped_column(Date, index=True)
    origin_location_id: Mapped[UUID | None] = mapped_column(ForeignKey("locations.id"))
    destination_location_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("locations.id")
    )
    freight_value: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    volume: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    status: Mapped[str] = mapped_column(String(12), default="REGISTERED", index=True)
    validation_status: Mapped[str] = mapped_column(
        String(12), default="PENDING", index=True
    )
    has_divergence: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
