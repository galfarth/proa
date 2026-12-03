from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.quotation import Input


class ProspectFilters(Input):
    company_id: UUID
    branch_id: UUID
    q: str = Field(default="", max_length=120)
    history_only: bool = False
    include_unconfirmed: bool = False
    origin: str = Field(default="", max_length=120)
    destination: str = Field(default="", max_length=120)
    origin_state: str = ""
    destination_state: str = ""
    product_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    capacity_min: Decimal | None = Field(default=None, gt=0)
    state: str = Field(default="", max_length=2)
    available_on: date | None = None
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)

    @field_validator("origin_state", "destination_state", "state")
    @classmethod
    def valid_uf(cls, value: str) -> str:
        value = value.strip().upper()
        if value and value not in set(
            (
                "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR "
                "PE PI RJ RN RS RO RR SC SP SE TO"
            ).split()
        ):
            raise ValueError("UF inválida.")
        return value


class InviteCarrier(Input):
    carrier_company_id: UUID


class ProspectEvidence(BaseModel):
    kind: Literal[
        "BRANCH_HISTORY",
        "DECLARED_COVERAGE",
        "DECLARED_CAPACITY",
        "OFFICIAL_DIRECTORY",
        "PLATFORM_REGISTRY",
    ]
    label: str
    detail: str


class ProspectResult(BaseModel):
    carrier_company_id: UUID
    carrier_name: str
    legal_name: str
    tax_id: str | None
    city: str
    state: str
    rntrc: str | None
    proposal_count: int
    contract_count: int
    historical_capacity: str | None
    declared_capacity: str | None
    coverage_states: list[str]
    coverage_is_test: bool
    development_coverage_ignored: bool
    vehicle_types: list[str]
    routes: list[str]
    evidence: list[ProspectEvidence]
    limitations: list[str]
    geographic_match: Literal["HISTORICAL_ROUTE", "DECLARED_STATES", "UNKNOWN"]
    explanation: str
    unconfirmed_criteria: list[str]
    availability_note: str
    can_invite: bool
    invitation_block_reason: str


class ProspectSummary(BaseModel):
    with_history: int
    with_coverage: int
    with_declared_capacity: int


class ProspectPage(BaseModel):
    items: list[ProspectResult]
    total: int
    summary: ProspectSummary
    page: int
    page_size: int
