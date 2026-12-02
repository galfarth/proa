from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.company import Record


class OperationalRecord(Record):
    code: Mapped[str] = mapped_column(String(40))
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )


class BusinessPartner(OperationalRecord, Base):
    __tablename__ = "business_partners"
    __table_args__ = (
        UniqueConstraint("id", "company_id", name="uq_business_partner_company"),
        UniqueConstraint("company_id", "code", name="uq_business_partner_code"),
        UniqueConstraint("company_id", "name", name="uq_business_partner_name"),
        Index(
            "uq_business_partner_tax_id",
            "company_id",
            "tax_id",
            unique=True,
            postgresql_where=text("tax_id IS NOT NULL AND length(tax_id) > 0"),
            sqlite_where=text("tax_id IS NOT NULL AND length(tax_id) > 0"),
        ),
        CheckConstraint(
            "identity_status IN ('PENDING','CONFIRMED')",
            name="ck_partner_identity_status",
        ),
    )
    legal_name: Mapped[str] = mapped_column(String(200), default="")
    trade_name: Mapped[str] = mapped_column(String(160), default="")
    tax_id: Mapped[str | None] = mapped_column(String(20))
    roles: Mapped[list[str]] = mapped_column(JSON, default=list)
    identity_status: Mapped[str] = mapped_column(String(10), default="PENDING")
    source_note: Mapped[str] = mapped_column(Text, default="")


class Recipient(OperationalRecord, Base):
    __tablename__ = "recipients"
    __table_args__ = (
        UniqueConstraint("id", "company_id", name="uq_recipient_company"),
        UniqueConstraint("company_id", "code", name="uq_recipient_code"),
        ForeignKeyConstraint(
            ["partner_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "classification IN ('PENDING','DELIVERY','LEGAL','OPERATIONAL')",
            name="ck_recipient_classification",
        ),
    )
    partner_id: Mapped[UUID] = mapped_column(index=True)
    classification: Mapped[str] = mapped_column(String(20), default="PENDING")
    contact_phone: Mapped[str] = mapped_column(String(30), default="")
    contact_email: Mapped[str] = mapped_column(String(320), default="")


class PartnerAddress(OperationalRecord, Base):
    __tablename__ = "partner_addresses"
    __table_args__ = (
        UniqueConstraint("id", "company_id", name="uq_partner_address_company"),
        UniqueConstraint("company_id", "code", name="uq_partner_address_code"),
        ForeignKeyConstraint(
            ["partner_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["recipient_id", "company_id"],
            ["recipients.id", "recipients.company_id"],
            ondelete="RESTRICT",
        ),
    )
    partner_id: Mapped[UUID] = mapped_column(index=True)
    recipient_id: Mapped[UUID | None] = mapped_column(index=True)
    address_type: Mapped[str] = mapped_column(String(20), default="DELIVERY")
    postal_code: Mapped[str] = mapped_column(String(20), default="")
    street: Mapped[str] = mapped_column(String(200), default="")
    number: Mapped[str] = mapped_column(String(30), default="")
    complement: Mapped[str] = mapped_column(String(120), default="")
    district: Mapped[str] = mapped_column(String(120), default="")
    city: Mapped[str] = mapped_column(String(120))
    state: Mapped[str] = mapped_column(String(2))
    country: Mapped[str] = mapped_column(String(2), default="BR")
    ibge_code: Mapped[str | None] = mapped_column(String(7))
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    contact_name: Mapped[str] = mapped_column(String(160), default="")
    contact_phone: Mapped[str] = mapped_column(String(30), default="")
    delivery_notes: Mapped[str] = mapped_column(Text, default="")

    @property
    def location_name(self) -> str:
        return self.name

    @property
    def is_incomplete(self) -> bool:
        return not all((self.postal_code, self.street, self.number, self.district))


class Warehouse(OperationalRecord, Base):
    __tablename__ = "warehouses"
    __table_args__ = (
        UniqueConstraint("id", "company_id", name="uq_warehouse_company"),
        UniqueConstraint("company_id", "code", name="uq_warehouse_code"),
        UniqueConstraint(
            "company_id",
            "operational_identifier",
            name="uq_warehouse_operational_identifier",
        ),
        ForeignKeyConstraint(
            ["operator_partner_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
            name="fk_warehouse_operator_company",
        ),
    )
    operational_identifier: Mapped[str] = mapped_column(String(20))
    tax_id: Mapped[str] = mapped_column(String(20), default="", server_default="")
    operator_partner_id: Mapped[UUID | None] = mapped_column()
    city: Mapped[str] = mapped_column(String(120))
    state: Mapped[str] = mapped_column(String(2))
    postal_code: Mapped[str] = mapped_column(String(20), default="")
    street: Mapped[str] = mapped_column(String(200), default="")
    number: Mapped[str] = mapped_column(String(30), default="")
    complement: Mapped[str] = mapped_column(String(120), default="")
    district: Mapped[str] = mapped_column(String(120), default="")
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    working_hours: Mapped[str] = mapped_column(Text, default="")
    scheduling_rules: Mapped[str] = mapped_column(Text, default="")
    operational_restrictions: Mapped[str] = mapped_column(Text, default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    supplier_links: Mapped[list["WarehouseSupplier"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )

    @property
    def supplier_ids(self) -> list[UUID]:
        return [link.supplier_id for link in self.supplier_links]


class WarehouseSupplier(Base):
    __tablename__ = "warehouse_suppliers"
    __table_args__ = (
        ForeignKeyConstraint(
            ["warehouse_id", "company_id"],
            ["warehouses.id", "warehouses.company_id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["supplier_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
        ),
    )
    warehouse_id: Mapped[UUID] = mapped_column(primary_key=True)
    supplier_id: Mapped[UUID] = mapped_column(primary_key=True)
    company_id: Mapped[UUID] = mapped_column(ForeignKey("companies.id"))
