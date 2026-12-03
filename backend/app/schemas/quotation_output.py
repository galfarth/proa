"""Explicit API response contracts; carrier operation excludes private fields."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel


class OptionOutput(BaseModel):
    id: UUID
    name: str


class MembershipOutput(BaseModel):
    id: UUID
    company_id: UUID
    company_name: str
    company_type: Literal["SHIPPER", "CARRIER"]
    branch_id: UUID | None
    branches: list[OptionOutput]


class BidOutput(BaseModel):
    quotation_mode: Literal["SEALED", "TARGET", "RANKING"]
    pricing_basis: Literal["TOTAL", "PER_TON", "PER_TRIP"]
    procurement_type: Literal["SPOT", "SCHEDULED_VOLUME", "PERIOD_CONTRACT"]
    id: UUID
    demand_id: UUID
    code: str
    round_number: int
    status: Literal["DRAFT", "OPEN", "UNDER_REVIEW", "AWARDED", "CLOSED", "CANCELLED"]
    publication_date: datetime | None
    deadline: datetime
    notes: str
    created_at: datetime
    updated_at: datetime


class BidDetailOutput(BidOutput):
    carrier_company_ids: list[UUID]


class OperationOutput(BaseModel):
    required_implement_id: UUID | None = None
    minimum_vehicle_capacity_t: str | None = None
    maximum_axle_count: int | None = None
    distance_km: str | None = None
    origin_location_id: UUID | None = None
    destination_location_id: UUID | None = None
    product_id: UUID | None = None
    packaging_id: UUID | None = None
    unit_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    route_id: UUID | None = None
    catalog_references: dict[str, dict] = {}
    id: UUID
    code: str
    company_id: UUID
    company_name: str
    branch_id: UUID
    branch_name: str
    origin: str
    destination: str
    product: str
    packaging: str
    volume: str
    unit: Literal["t", "kg", "l", "un", "sc"]
    package_quantity: str | None = None
    loading_date: date
    loading_end_date: date
    delivery_information: str
    vehicle_requirements: str
    quotation_model: Literal["CLOSED"]
    minimum_validity_days: int
    payment_terms: str
    adjustment: str
    created_at: datetime
    updated_at: datetime


class DemandOutput(OperationOutput):
    status: Literal["DRAFT", "QUOTATION", "DECISION"]
    created_by: UUID
    created_by_name: str
    operational_notes: str
    commercial_notes: str
    target_value: str | None
    bids: list[BidOutput]
    proposal_count: int


class ProposalOutput(BaseModel):
    fleet_capability_id: UUID | None = None
    compatibility_snapshot: dict | None = None
    vehicle_type_id: UUID | None = None
    id: UUID
    code: str
    bid_id: UUID
    bid_code: str
    carrier_company_id: UUID
    carrier_branch_id: UUID
    carrier_name: str
    freight_value: str
    price_per_ton: str | None
    available_capacity: str
    vehicle_type: str
    validity_date: date
    loading_availability: date
    notes: str
    status: Literal["SUBMITTED", "SELECTED", "NOT_SELECTED", "EXPIRED", "WITHDRAWN"]
    created_at: datetime
    updated_at: datetime
    demand: OperationOutput


class OpportunityOutput(BidOutput):
    disclosed_target: str | None = None
    own_price_rank: int | None = None
    demand: OperationOutput
    my_proposals: list[ProposalOutput]


class PageOutput[T](BaseModel):
    items: list[T]
    total: int
    counts: dict[str, int]
    page: int
    page_size: int
