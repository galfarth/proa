from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, Date, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class Contract(Record, Base):
    __tablename__ = "contracts"
    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT','ACTIVE','COMPLETED','CANCELLED','EXPIRED')",
            name="ck_contract_status",
        ),
        CheckConstraint(
            "pricing_basis IN ('TOTAL','PER_TON','PER_TRIP')",
            name="ck_contract_pricing",
        ),
        CheckConstraint("valid_until >= valid_from", name="ck_contract_dates"),
        CheckConstraint(
            "contracted_volume > 0 AND consumed_volume >= 0 "
            "AND consumed_volume <= contracted_volume",
            name="ck_contract_volume",
        ),
        CheckConstraint("freight_value > 0", name="ck_contract_freight"),
        CheckConstraint(
            "(contracting_method = 'SELECTION' AND proposal_id IS NOT NULL "
            "AND bid_selection_id IS NOT NULL) OR "
            "(contracting_method = 'DIRECT' AND proposal_id IS NULL "
            "AND bid_selection_id IS NULL)",
            name="ck_contract_source",
        ),
    )
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    branch_id: Mapped[UUID] = mapped_column(ForeignKey("branches.id"), index=True)
    carrier_company_id: Mapped[UUID] = mapped_column(
        ForeignKey("companies.id"), index=True
    )
    carrier_branch_id: Mapped[UUID] = mapped_column(
        ForeignKey("branches.id"), index=True
    )
    demand_id: Mapped[UUID] = mapped_column(ForeignKey("demands.id"), index=True)
    bid_id: Mapped[UUID] = mapped_column(ForeignKey("bids.id"), index=True)
    contracting_method: Mapped[str] = mapped_column(
        String(12), default="SELECTION", server_default="SELECTION"
    )
    proposal_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("proposals.id"), index=True
    )
    bid_selection_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("bid_selections.id"), unique=True
    )
    contract_number: Mapped[str] = mapped_column(String(40), unique=True)
    origin_location_id: Mapped[UUID | None] = mapped_column(ForeignKey("locations.id"))
    destination_location_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("locations.id")
    )
    product_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("products.id"), index=True
    )
    packaging_id: Mapped[UUID | None] = mapped_column(ForeignKey("packagings.id"))
    unit_id: Mapped[UUID | None] = mapped_column(ForeignKey("units.id"))
    vehicle_type_id: Mapped[UUID | None] = mapped_column(ForeignKey("vehicle_types.id"))
    pricing_basis: Mapped[str] = mapped_column(String(8))
    contracted_volume: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    consumed_volume: Mapped[Decimal] = mapped_column(
        Numeric(14, 3), default=0, server_default="0"
    )
    freight_value: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    price_per_ton: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    valid_from: Mapped[date] = mapped_column(Date)
    valid_until: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(12), default="DRAFT", index=True)
    commercial_snapshot: Mapped[dict] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql")
    )
    notes: Mapped[str] = mapped_column(Text, default="")
    cancellation_reason: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[UUID] = mapped_column(ForeignKey("user_profiles.id"), index=True)
