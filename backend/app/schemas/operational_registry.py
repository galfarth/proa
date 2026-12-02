from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.integrations import identifiers


class BaseInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    company_id: UUID
    name: str = Field(min_length=1, max_length=200)
    is_active: bool = True


class PartnerInput(BaseInput):
    legal_name: str = Field(default="", max_length=200)
    trade_name: str = Field(default="", max_length=160)
    tax_id: str | None = Field(default=None, max_length=20)
    roles: list[Literal["CUSTOMER", "SUPPLIER", "BILL_TO"]] = Field(min_length=1)
    identity_status: Literal["PENDING", "CONFIRMED"] = "PENDING"
    source_note: str = Field(default="", max_length=2000)

    @field_validator("roles")
    @classmethod
    def unique_roles(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("Papéis duplicados.")
        return value


class RecipientInput(BaseInput):
    partner_id: UUID
    classification: Literal["PENDING", "DELIVERY", "LEGAL", "OPERATIONAL"] = "PENDING"
    contact_phone: str = Field(default="", max_length=30)
    contact_email: str = Field(default="", max_length=320)


class AddressInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    company_id: UUID
    location_name: str = Field(min_length=1, max_length=200)
    is_active: bool = True
    partner_id: UUID
    recipient_id: UUID | None = None
    address_type: Literal["DELIVERY", "BILLING", "OTHER"] = "DELIVERY"
    postal_code: str = Field(default="", max_length=20)
    street: str = Field(default="", max_length=200)
    number: str = Field(default="", max_length=30)
    complement: str = Field(default="", max_length=120)
    district: str = Field(default="", max_length=120)
    city: str = Field(min_length=1, max_length=120)
    state: str = Field(min_length=2, max_length=2)
    country: str = Field(default="BR", min_length=2, max_length=2)
    ibge_code: str | None = Field(default=None, pattern=r"^\d{7}$")
    latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    longitude: Decimal | None = Field(default=None, ge=-180, le=180)
    contact_name: str = Field(default="", max_length=160)
    contact_phone: str = Field(default="", max_length=30)
    delivery_notes: str = Field(default="", max_length=4000)


class WarehouseInput(BaseInput):
    operational_identifier: str = Field(min_length=1, max_length=20)
    tax_id: str = Field(default="", max_length=20)
    operator_partner_id: UUID | None = None
    city: str = Field(min_length=1, max_length=120)
    state: str = Field(min_length=2, max_length=2)
    postal_code: str = Field(default="", max_length=20)
    street: str = Field(default="", max_length=200)
    number: str = Field(default="", max_length=30)
    complement: str = Field(default="", max_length=120)
    district: str = Field(default="", max_length=120)
    latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    longitude: Decimal | None = Field(default=None, ge=-180, le=180)
    working_hours: str = Field(default="", max_length=4000)
    scheduling_rules: str = Field(default="", max_length=4000)
    operational_restrictions: str = Field(default="", max_length=4000)
    notes: str = Field(default="", max_length=4000)
    supplier_ids: list[UUID] = Field(default_factory=list)

    @field_validator("tax_id")
    @classmethod
    def valid_cnpj(cls, value):
        # Optional: when informed it must be a valid CNPJ, stored without mask.
        return identifiers.cnpj(value) if value else ""


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    code: str
    created_at: datetime
    updated_at: datetime


class PartnerOutput(PartnerInput, Output):
    pass


class RecipientOutput(RecipientInput, Output):
    pass


class AddressOutput(AddressInput, Output):
    is_incomplete: bool


class WarehouseOutput(WarehouseInput, Output):
    pass


class Page(BaseModel):
    items: list[dict]
    total: int
