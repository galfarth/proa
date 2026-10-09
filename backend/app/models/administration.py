from uuid import UUID

from sqlalchemy import JSON, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class CompanyDetails(Base):
    __tablename__ = "company_details"
    company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), primary_key=True
    )
    postal_code: Mapped[str] = mapped_column(String(8), default="")
    street: Mapped[str] = mapped_column(String(200), default="")
    number: Mapped[str] = mapped_column(String(30), default="")
    complement: Mapped[str] = mapped_column(String(120), default="")
    district: Mapped[str] = mapped_column(String(120), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    state: Mapped[str] = mapped_column(String(2), default="")
    contact_name: Mapped[str] = mapped_column(String(160), default="")
    contact_email: Mapped[str] = mapped_column(String(320), default="")
    contact_phone: Mapped[str] = mapped_column(String(40), default="")
    coverage_states: Mapped[list[str]] = mapped_column(JSON, default=list)


class CompanyVehicleType(Base):
    __tablename__ = "company_vehicle_types"
    company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), primary_key=True
    )
    vehicle_type_id: Mapped[UUID] = mapped_column(
        ForeignKey("vehicle_types.id"), primary_key=True
    )


class ActivityLog(Record, Base):
    __tablename__ = "activity_logs"
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"), index=True)
    company_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    event: Mapped[str] = mapped_column(String(80), index=True)
    resource_type: Mapped[str] = mapped_column(String(60))
    resource_id: Mapped[UUID] = mapped_column(index=True)
    summary: Mapped[str] = mapped_column(Text, default="")
