from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.quotation import Input


class CteInput(Input):
    contract_id: UUID
    access_key: str | None = Field(default=None, pattern=r"^\d{44}$")
    number: str = Field(min_length=1, max_length=40)
    series: str = Field(default="", max_length=10)
    issue_date: date
    volume: Decimal = Field(gt=0, max_digits=14, decimal_places=3)
    freight_value: Decimal = Field(gt=0, max_digits=14, decimal_places=2)


class CteFilters(Input):
    q: str = Field(default="", max_length=240)
    contract_id: UUID | None = None
    carrier_company_id: UUID | None = None
    company_id: UUID | None = None
    branch_id: UUID | None = None
    date_from: date | None = None
    date_to: date | None = None
    validation_status: str | None = None
    has_divergence: bool | None = None
    unbilled: bool | None = None
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class CteOutput(BaseModel):
    id: UUID
    contract_id: UUID
    contract_number: str
    carrier_company_id: UUID
    shipper_company_id: UUID
    carrier_name: str
    company_name: str
    access_key: str | None
    number: str
    series: str
    issue_date: date
    origin_location_id: UUID | None
    destination_location_id: UUID | None
    origin: str
    destination: str
    freight_value: str
    volume: str
    unit: str
    status: str
    validation_status: str
    has_divergence: bool
    # XML (fiscal import), PROA_GENERATED (non-fiscal, from the contract),
    # DEMONSTRATION (seeded record) or MANUAL (legacy entry).
    document_source: str = "XML"
    # Filled in invoice context: freight the contract defines for this CT-e.
    expected_value: str | None = None
    created_at: datetime
    updated_at: datetime


class CteInvoiceRef(BaseModel):
    id: UUID
    invoice_number: str
    status: str
    due_date: date


class CteVehicleRef(BaseModel):
    index: int
    count: int
    capacity_t: str
    capacity_source: str


class CteDetailOutput(CteOutput):
    contract_status: str
    # Terms copied from the contract snapshot (product, packaging, vehicle...).
    contract_terms: dict[str, str] = {}
    contracted_volume: str | None = None
    contracted_freight: str | None = None
    expected_value: str | None = None
    # Volume of every registered CT-e of the contract, this one included.
    documented_volume: str
    invoice: CteInvoiceRef | None = None
    # Vehicle this generated CT-e documents when PROA split the contract.
    vehicle: CteVehicleRef | None = None
