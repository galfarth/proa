"""Operational catalogs. Private records always belong to one company."""

from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.company import Record


class NamedRecord(Record):
    code: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(160))
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )


def private_constraints(table: str):
    return (
        UniqueConstraint("id", "company_id", name=f"uq_{table}_company"),
        UniqueConstraint("company_id", "code", name=f"uq_{table}_code"),
        CheckConstraint("length(trim(name)) > 0", name=f"ck_{table}_name"),
        Index(f"ix_{table}_company_active_name", "company_id", "is_active", "name"),
    )


class Location(NamedRecord, Base):
    __tablename__ = "locations"
    __table_args__ = (
        *private_constraints("locations"),
        CheckConstraint(
            "location_type IN ('CUSTOMER','WAREHOUSE','FACTORY','PORT','FARM',"
            "'BRANCH','OTHER')",
            name="ck_location_type",
        ),
        CheckConstraint(
            "latitude IS NULL OR latitude BETWEEN -90 AND 90",
            name="ck_location_latitude",
        ),
        CheckConstraint(
            "longitude IS NULL OR longitude BETWEEN -180 AND 180",
            name="ck_location_longitude",
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    location_type: Mapped[str] = mapped_column(String(10))
    tax_id: Mapped[str | None] = mapped_column(String(20))
    city: Mapped[str] = mapped_column(String(120), default="")
    state: Mapped[str] = mapped_column(String(2), default="")
    country: Mapped[str] = mapped_column(String(2), default="BR")
    street: Mapped[str] = mapped_column(String(200), default="")
    number: Mapped[str] = mapped_column(String(30), default="")
    complement: Mapped[str] = mapped_column(String(120), default="")
    district: Mapped[str] = mapped_column(String(120), default="")
    postal_code: Mapped[str] = mapped_column(String(20), default="")
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    contact_name: Mapped[str | None] = mapped_column(String(160))
    contact_phone: Mapped[str | None] = mapped_column(String(30))
    # Set when the location mirrors a customer's delivery address.
    partner_address_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("partner_addresses.id", ondelete="SET NULL"), unique=True
    )


class Packaging(NamedRecord, Base):
    __tablename__ = "packagings"
    __table_args__ = (
        *private_constraints("packagings"),
        CheckConstraint(
            "packaging_kind IN ('UNITIZED','BULK','UNKNOWN')",
            name="ck_packaging_kind",
        ),
        CheckConstraint(
            "nominal_weight_kg IS NULL OR nominal_weight_kg > 0",
            name="ck_packaging_weight",
        ),
        CheckConstraint(
            "measurement_dimension IN ('MASS','VOLUME','COUNT','OTHER')",
            name="ck_packaging_dimension",
        ),
        CheckConstraint(
            "nominal_capacity IS NULL OR nominal_capacity > 0",
            name="ck_packaging_capacity",
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    description: Mapped[str] = mapped_column(Text, default="")
    packaging_kind: Mapped[str] = mapped_column(String(10), default="UNKNOWN")
    nominal_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(14, 3))
    count_unit_symbol: Mapped[str | None] = mapped_column(String(10))
    measurement_dimension: Mapped[str] = mapped_column(
        String(8), default="MASS", server_default="MASS"
    )
    nominal_capacity: Mapped[Decimal | None] = mapped_column(Numeric(14, 3))
    capacity_unit_symbol: Mapped[str | None] = mapped_column(String(10))


class Unit(NamedRecord, Base):
    __tablename__ = "units"
    __table_args__ = (
        UniqueConstraint("code", name="uq_units_code"),
        CheckConstraint(
            "measurement_dimension IN ('MASS','COUNT','VOLUME','OTHER')",
            name="ck_unit_dimension",
        ),
        CheckConstraint("decimal_precision BETWEEN 0 AND 6", name="ck_unit_precision"),
    )
    symbol: Mapped[str] = mapped_column(String(20))
    measurement_dimension: Mapped[str] = mapped_column(String(6))
    decimal_precision: Mapped[int] = mapped_column(Integer, default=3)


class VehicleType(NamedRecord, Base):
    __tablename__ = "vehicle_types"
    __table_args__ = (
        UniqueConstraint("code", name="uq_vehicle_types_code"),
        CheckConstraint(
            "category IN ('LIGHT','RIGID','TRACTOR','COMBINATION')",
            name="ck_vehicle_type_category",
        ),
        CheckConstraint(
            "axle_count IS NULL OR axle_count BETWEEN 2 AND 12",
            name="ck_vehicle_type_axles",
        ),
    )
    description: Mapped[str] = mapped_column(Text, default="")
    # LIGHT: VUC/3-4; RIGID: single-unit truck; TRACTOR: tractor unit only;
    # COMBINATION: tractor + trailer(s), axles of the whole composition.
    category: Mapped[str] = mapped_column(
        String(20), default="RIGID", server_default="RIGID"
    )
    axle_count: Mapped[int | None] = mapped_column(Integer)


class Product(NamedRecord, Base):
    __tablename__ = "products"
    __table_args__ = (
        *private_constraints("products"),
        ForeignKeyConstraint(
            ["default_packaging_id", "company_id"],
            ["packagings.id", "packagings.company_id"],
            name="fk_product_packaging_company",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "density_status IN ('PENDING','CONFIRMED')",
            name="ck_product_density_status",
        ),
        CheckConstraint(
            "density_kg_per_l IS NULL OR density_kg_per_l > 0",
            name="ck_product_density_value",
        ),
        CheckConstraint(
            "density_status <> 'CONFIRMED' OR "
            "(density_kg_per_l IS NOT NULL AND length(trim(density_source)) > 0)",
            name="ck_product_confirmed_density",
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    description: Mapped[str] = mapped_column(Text, default="")
    default_unit_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT")
    )
    default_packaging_id: Mapped[UUID | None] = mapped_column()
    density_kg_per_l: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))
    density_status: Mapped[str] = mapped_column(
        String(10), default="PENDING", server_default="PENDING"
    )
    density_source: Mapped[str] = mapped_column(Text, default="", server_default="")
    packaging_links: Mapped[list["ProductPackaging"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )

    @property
    def compatible_packaging_ids(self) -> list[UUID]:
        return [link.packaging_id for link in self.packaging_links]


class ProductPackaging(Base):
    __tablename__ = "product_packagings"
    __table_args__ = (
        ForeignKeyConstraint(
            ["product_id", "company_id"],
            ["products.id", "products.company_id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["packaging_id", "company_id"],
            ["packagings.id", "packagings.company_id"],
            ondelete="RESTRICT",
        ),
    )
    product_id: Mapped[UUID] = mapped_column(primary_key=True)
    packaging_id: Mapped[UUID] = mapped_column(primary_key=True)
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))


class Route(NamedRecord, Base):
    __tablename__ = "routes"
    __table_args__ = (
        *private_constraints("routes"),
        ForeignKeyConstraint(
            ["origin_location_id", "company_id"],
            ["locations.id", "locations.company_id"],
            name="fk_route_origin_company",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["destination_location_id", "company_id"],
            ["locations.id", "locations.company_id"],
            name="fk_route_destination_company",
            ondelete="RESTRICT",
        ),
        UniqueConstraint(
            "id",
            "company_id",
            "origin_location_id",
            "destination_location_id",
            name="uq_route_endpoints_company",
        ),
        CheckConstraint(
            "distance_km IS NULL OR distance_km > 0", name="ck_route_distance"
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"))
    origin_location_id: Mapped[UUID] = mapped_column(index=True)
    destination_location_id: Mapped[UUID] = mapped_column(index=True)
    distance_km: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
