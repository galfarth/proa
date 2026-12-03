from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.schemas.quotation import Input, Money, Name, Note


class DirectContractInput(Input):
    request_id: UUID
    carrier_company_id: UUID
    carrier_branch_id: UUID
    amount: Money
    valid_from: date
    valid_until: date
    payment_terms: Name
    adjustment: str = Field(default="", max_length=240)
    justification: str = Field(min_length=1, max_length=4000)
    notes: Note = ""

    @model_validator(mode="after")
    def dates(self):
        if self.valid_until < self.valid_from:
            raise ValueError("Vigência inválida.")
        return self


class DirectCarrierOption(BaseModel):
    company_id: UUID
    company_name: str
    branch_id: UUID
    branch_name: str
    city: str
    state: str


class ContractPatch(Input):
    valid_from: date
    valid_until: date
    notes: Note = ""

    @model_validator(mode="after")
    def dates(self):
        if self.valid_until < self.valid_from:
            raise ValueError("Vigência inválida.")
        return self


class Cancellation(Input):
    reason: str = Field(min_length=1, max_length=4000)


class ContractFilters(Input):
    q: str = Field(default="", max_length=240)
    status: str | None = None
    company_id: UUID | None = None
    branch_id: UUID | None = None
    carrier_company_id: UUID | None = None
    product_id: UUID | None = None
    product: str = Field(default="", max_length=160)
    route: str = Field(default="", max_length=240)
    date_from: date | None = None
    date_to: date | None = None
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class ContractOutput(BaseModel):
    id: UUID
    company_id: UUID
    branch_id: UUID
    carrier_company_id: UUID
    carrier_branch_id: UUID
    demand_id: UUID
    bid_id: UUID
    contracting_method: Literal["SELECTION", "DIRECT"]
    proposal_id: UUID | None
    bid_selection_id: UUID | None
    contract_number: str
    origin_location_id: UUID | None
    destination_location_id: UUID | None
    product_id: UUID | None
    packaging_id: UUID | None
    unit_id: UUID | None
    vehicle_type_id: UUID | None
    company_name: str
    carrier_name: str
    origin: str
    destination: str
    product: str
    unit: str
    pricing_basis: str
    contracted_volume: str
    consumed_volume: str
    remaining_volume: str
    freight_value: str
    price_per_ton: str | None
    valid_from: date
    valid_until: date
    status: Literal["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"]
    commercial_snapshot: dict
    notes: str
    cancellation_reason: str
    created_at: datetime
    updated_at: datetime
