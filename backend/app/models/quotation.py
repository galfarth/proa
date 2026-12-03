from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    DateTime,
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


class Demand(Record, Base):
    code: Mapped[str] = mapped_column(String(40), unique=True, default=automatic("DEM"))
    __tablename__ = "demands"
    __table_args__ = (
        *[
            ForeignKeyConstraint(
                [column, "company_id"],
                [f"{table}.id", f"{table}.company_id"],
                name=f"fk_demand_{column.removesuffix('_id')}_company",
                ondelete="RESTRICT",
            )
            for column, table in [
                ("origin_location_id", "locations"),
                ("destination_location_id", "locations"),
                ("product_id", "products"),
                ("packaging_id", "packagings"),
            ]
        ],
        ForeignKeyConstraint(
            ["route_id", "company_id", "origin_location_id", "destination_location_id"],
            [
                "routes.id",
                "routes.company_id",
                "routes.origin_location_id",
                "routes.destination_location_id",
            ],
            name="fk_demand_route_endpoints_company",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "route_id IS NULL OR (origin_location_id IS NOT NULL AND "
            "destination_location_id IS NOT NULL)",
            name="ck_demand_route_endpoints",
        ),
        ForeignKeyConstraint(
            ["branch_id", "company_id"],
            ["branches.id", "branches.company_id"],
            name="fk_demand_branch_company",
        ),
        CheckConstraint("status IN ('DRAFT','QUOTATION')", name="ck_demand_status"),
        CheckConstraint("unit IN ('t','kg','l','un','sc')", name="ck_demand_unit"),
        CheckConstraint("volume > 0", name="ck_demand_volume"),
        CheckConstraint(
            "package_quantity IS NULL OR package_quantity >= 0",
            name="ck_demand_package_quantity",
        ),
        CheckConstraint(
            "minimum_vehicle_capacity_t IS NULL OR minimum_vehicle_capacity_t > 0",
            name="ck_demand_vehicle_capacity",
        ),
        CheckConstraint(
            "distance_km IS NULL OR distance_km > 0", name="ck_demand_distance"
        ),
        CheckConstraint(
            "maximum_axle_count IS NULL OR maximum_axle_count BETWEEN 1 AND 30",
            name="ck_demand_max_axles",
        ),
        CheckConstraint(
            "target_value IS NULL OR target_value > 0", name="ck_demand_target"
        ),
        CheckConstraint(
            "minimum_validity_days BETWEEN 1 AND 365", name="ck_demand_validity"
        ),
        CheckConstraint("loading_end_date >= loading_date", name="ck_demand_window"),
        CheckConstraint("quotation_model = 'CLOSED'", name="ck_demand_model"),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    branch_id: Mapped[UUID] = mapped_column(index=True)
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"), index=True)
    origin_location_id: Mapped[UUID | None] = mapped_column(index=True)
    destination_location_id: Mapped[UUID | None] = mapped_column(index=True)
    product_id: Mapped[UUID | None] = mapped_column(index=True)
    packaging_id: Mapped[UUID | None] = mapped_column(index=True)
    unit_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), index=True
    )
    vehicle_type_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("vehicle_types.id", ondelete="RESTRICT"), index=True
    )
    route_id: Mapped[UUID | None] = mapped_column(index=True)
    origin: Mapped[str] = mapped_column(String(240))
    destination: Mapped[str] = mapped_column(String(240))
    product: Mapped[str] = mapped_column(String(160))
    packaging: Mapped[str] = mapped_column(String(160))
    volume: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    package_quantity: Mapped[Decimal | None] = mapped_column(Numeric(14, 3))
    unit: Mapped[str] = mapped_column(String(2))
    loading_date: Mapped[date] = mapped_column(Date, index=True)
    loading_end_date: Mapped[date] = mapped_column(Date)
    delivery_information: Mapped[str] = mapped_column(Text, default="")
    required_implement_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("vehicle_implements.id", name="fk_demand_required_implement")
    )
    minimum_vehicle_capacity_t: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    maximum_axle_count: Mapped[int | None] = mapped_column(Integer)
    distance_km: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    vehicle_requirements: Mapped[str] = mapped_column(Text, default="")
    operational_notes: Mapped[str] = mapped_column(Text, default="")
    commercial_notes: Mapped[str] = mapped_column(Text, default="")
    quotation_model: Mapped[str] = mapped_column(String(6), default="CLOSED")
    target_value: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    minimum_validity_days: Mapped[int] = mapped_column(Integer, default=5)
    payment_terms: Mapped[str] = mapped_column(String(240))
    adjustment: Mapped[str] = mapped_column(String(240), default="")
    status: Mapped[str] = mapped_column(String(12), default="DRAFT", index=True)


class Bid(Record, Base):
    code: Mapped[str] = mapped_column(String(40), unique=True, default=automatic("BID"))
    __tablename__ = "bids"
    __table_args__ = (
        UniqueConstraint("demand_id", "round_number", name="uq_bid_round"),
        CheckConstraint(
            "quotation_mode IN ('SEALED','TARGET','RANKING')", name="ck_bid_mode"
        ),
        CheckConstraint(
            "pricing_basis IN ('TOTAL','PER_TON','PER_TRIP')", name="ck_bid_pricing"
        ),
        CheckConstraint(
            "procurement_type IN ('SPOT','SCHEDULED_VOLUME','PERIOD_CONTRACT')",
            name="ck_bid_procurement",
        ),
        CheckConstraint(
            "status IN ('DRAFT','OPEN','UNDER_REVIEW','AWARDED','CLOSED','CANCELLED')",
            name="ck_bid_status",
        ),
        CheckConstraint("round_number > 0", name="ck_bid_round"),
        CheckConstraint(
            "(status = 'DRAFT' AND publication_date IS NULL) OR (status <> "
            "'DRAFT' AND publication_date IS NOT NULL)",
            name="ck_bid_publication",
        ),
        CheckConstraint(
            "publication_date IS NULL OR deadline > publication_date",
            name="ck_bid_deadline",
        ),
    )
    demand_id: Mapped[UUID] = mapped_column(ForeignKey("demands.id"), index=True)
    quotation_mode: Mapped[str] = mapped_column(
        String(8), default="SEALED", server_default="SEALED"
    )
    pricing_basis: Mapped[str] = mapped_column(
        String(8), default="TOTAL", server_default="TOTAL"
    )
    procurement_type: Mapped[str] = mapped_column(
        String(16), default="SPOT", server_default="SPOT"
    )
    round_number: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(12), default="DRAFT", index=True)
    publication_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"), index=True)


class BidCarrier(Record, Base):
    __tablename__ = "bid_carriers"
    __table_args__ = (
        UniqueConstraint("bid_id", "carrier_company_id", name="uq_bid_carrier"),
    )
    bid_id: Mapped[UUID] = mapped_column(ForeignKey("bids.id"), index=True)
    carrier_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )


class Proposal(Record, Base):
    code: Mapped[str] = mapped_column(
        String(40), unique=True, default=automatic("PROP")
    )
    __tablename__ = "proposals"
    __table_args__ = (
        ForeignKeyConstraint(
            ["fleet_capability_id", "carrier_company_id"],
            ["fleet_capabilities.id", "fleet_capabilities.company_id"],
            name="fk_proposal_fleet_company",
        ),
        ForeignKeyConstraint(
            ["bid_id", "carrier_company_id"],
            ["bid_carriers.bid_id", "bid_carriers.carrier_company_id"],
            name="fk_proposal_invitation",
        ),
        ForeignKeyConstraint(
            ["carrier_branch_id", "carrier_company_id"],
            ["branches.id", "branches.company_id"],
            name="fk_proposal_branch_company",
        ),
        UniqueConstraint(
            "bid_id", "carrier_company_id", name="uq_proposal_bid_carrier"
        ),
        UniqueConstraint("id", "bid_id", name="uq_proposal_id_bid"),
        CheckConstraint("freight_value > 0", name="ck_proposal_freight"),
        CheckConstraint(
            "price_per_ton IS NULL OR price_per_ton > 0", name="ck_proposal_ton"
        ),
        CheckConstraint("available_capacity > 0", name="ck_proposal_capacity"),
        CheckConstraint(
            "status IN ('SUBMITTED','SELECTED','NOT_SELECTED','EXPIRED','WITHDRAWN')",
            name="ck_proposal_status",
        ),
    )
    bid_id: Mapped[UUID] = mapped_column(ForeignKey("bids.id"), index=True)
    carrier_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    carrier_branch_id: Mapped[UUID] = mapped_column(index=True)
    submitted_by: Mapped[UUID] = mapped_column(
        ForeignKey("user_profiles.id"), index=True
    )
    freight_value: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    price_per_ton: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    available_capacity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    vehicle_type: Mapped[str] = mapped_column(String(160))
    vehicle_type_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("vehicle_types.id", ondelete="RESTRICT"), index=True
    )
    fleet_capability_id: Mapped[UUID | None] = mapped_column()
    compatibility_snapshot: Mapped[dict | None] = mapped_column(JSON)
    validity_date: Mapped[date] = mapped_column(Date)
    loading_availability: Mapped[date] = mapped_column(Date)
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(12), default="SUBMITTED", index=True)
