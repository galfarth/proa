"""Declared commercial capabilities are separate from individual vehicles."""

from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.commercial_code import automatic
from app.models.company import Record
from app.models.master_data import NamedRecord


class VehicleImplement(NamedRecord, Base):
    __tablename__ = "vehicle_implements"
    __table_args__ = (UniqueConstraint("code", name="uq_vehicle_implements_code"),)


class FleetCapability(Record, Base):
    __tablename__ = "fleet_capabilities"
    __table_args__ = (
        UniqueConstraint("id", "company_id", name="uq_fleet_capability_company"),
        CheckConstraint("capacity_t > 0", name="ck_fleet_capacity_positive"),
        CheckConstraint(
            "axle_count IS NULL OR axle_count > 0", name="ck_fleet_axles_positive"
        ),
        CheckConstraint(
            "ownership IN ('OWN','AGGREGATED','OUTSOURCED')", name="ck_fleet_ownership"
        ),
        CheckConstraint(
            "available_until IS NULL OR available_from IS NULL "
            "OR available_until >= available_from",
            name="ck_fleet_availability",
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    vehicle_type_id: Mapped[UUID] = mapped_column(ForeignKey("vehicle_types.id"))
    implement_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("vehicle_implements.id")
    )
    ownership: Mapped[str] = mapped_column(String(12))
    capacity_t: Mapped[Decimal] = mapped_column(Numeric(12, 3))
    axle_count: Mapped[int | None] = mapped_column(Integer)
    axle_configuration: Mapped[str] = mapped_column(String(60), default="")
    body_type: Mapped[str] = mapped_column(String(100), default="")
    restrictions: Mapped[str] = mapped_column(Text, default="")
    available_from: Mapped[date | None] = mapped_column(Date)
    available_until: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))


class FleetVehicle(Record, Base):
    __tablename__ = "fleet_vehicles"
    __table_args__ = (
        ForeignKeyConstraint(
            ["capability_id", "company_id"],
            ["fleet_capabilities.id", "fleet_capabilities.company_id"],
            name="fk_fleet_vehicle_capability_company",
        ),
        UniqueConstraint("company_id", "plate", name="uq_fleet_vehicle_company_plate"),
    )
    code: Mapped[str] = mapped_column(String(40), unique=True, default=automatic("VEI"))
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    capability_id: Mapped[UUID] = mapped_column()
    plate: Mapped[str] = mapped_column(String(7))
    description: Mapped[str] = mapped_column(String(200), default="")
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
