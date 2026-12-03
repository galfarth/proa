from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

Money = Annotated[Decimal, Field(gt=0, max_digits=14, decimal_places=2)]
Quantity = Annotated[Decimal, Field(gt=0, max_digits=14, decimal_places=3)]
Name = Annotated[str, Field(min_length=1, max_length=240)]
Note = Annotated[str, Field(max_length=4000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class DemandInput(Input):
    required_implement_id: UUID | None = None
    minimum_vehicle_capacity_t: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=3
    )
    maximum_axle_count: int | None = Field(default=None, ge=1, le=30)
    distance_km: Decimal | None = Field(
        default=None, gt=0, le=100000, max_digits=12, decimal_places=3
    )
    origin_location_id: UUID | None = None
    destination_location_id: UUID | None = None
    product_id: UUID | None = None
    packaging_id: UUID | None = None
    unit_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    route_id: UUID | None = None
    company_id: UUID
    branch_id: UUID
    origin: Name = ""
    destination: Name = ""
    product: Annotated[str, Field(min_length=1, max_length=160)] = ""
    packaging: Annotated[str, Field(min_length=1, max_length=160)] = ""
    volume: Quantity
    unit: Literal["t", "kg", "l", "un", "sc"] = "t"
    package_quantity: Decimal | None = Field(
        default=None, ge=0, max_digits=14, decimal_places=3
    )
    loading_date: date
    loading_end_date: date
    delivery_information: Note = ""
    vehicle_requirements: Note = ""
    operational_notes: Note = ""
    commercial_notes: Note = ""
    quotation_model: Literal["CLOSED"] = "CLOSED"
    target_value: Money | None = None
    minimum_validity_days: int = Field(default=5, ge=1, le=365)
    payment_terms: Name
    adjustment: Annotated[str, Field(max_length=240)] = ""

    @model_validator(mode="after")
    def window(self):
        if self.loading_end_date < self.loading_date:
            raise ValueError("O fim da janela deve ser posterior ou igual ao início.")
        return self


class DemandPatch(Input):
    required_implement_id: UUID | None = None
    minimum_vehicle_capacity_t: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=3
    )
    maximum_axle_count: int | None = Field(default=None, ge=1, le=30)
    distance_km: Decimal | None = Field(
        default=None, gt=0, le=100000, max_digits=12, decimal_places=3
    )
    origin_location_id: UUID | None = None
    destination_location_id: UUID | None = None
    product_id: UUID | None = None
    packaging_id: UUID | None = None
    unit_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    route_id: UUID | None = None
    # Omitted fields preserve the draft; explicit null is rejected by service.
    origin: Name | None = None
    destination: Name | None = None
    product: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    packaging: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    volume: Quantity | None = None
    unit: Literal["t", "kg", "l", "un", "sc"] | None = None
    package_quantity: Decimal | None = Field(
        default=None, ge=0, max_digits=14, decimal_places=3
    )
    loading_date: date | None = None
    loading_end_date: date | None = None
    delivery_information: Note | None = None
    vehicle_requirements: Note | None = None
    operational_notes: Note | None = None
    commercial_notes: Note | None = None
    target_value: Money | None = None
    minimum_validity_days: int | None = Field(default=None, ge=1, le=365)
    payment_terms: Name | None = None
    adjustment: Annotated[str, Field(max_length=240)] | None = None


class BidInput(Input):
    quotation_mode: Literal["SEALED", "TARGET", "RANKING"] = "SEALED"
    pricing_basis: Literal["TOTAL", "PER_TON", "PER_TRIP"] = "TOTAL"
    procurement_type: Literal["SPOT", "SCHEDULED_VOLUME", "PERIOD_CONTRACT"] = "SPOT"
    deadline: AwareDatetime
    carrier_company_ids: list[UUID] = Field(min_length=1, max_length=100)
    notes: Note = ""

    @model_validator(mode="after")
    def unique_carriers(self):
        if len(set(self.carrier_company_ids)) != len(self.carrier_company_ids):
            raise ValueError("Transportadoras duplicadas.")
        return self


class ProposalInput(Input):
    fleet_capability_id: UUID | None = None
    compatibility_acknowledged: bool = False
    vehicle_type_id: UUID | None = None
    # A carrier may serve one operation with more than one vehicle type; the one
    # above is the main vehicle, used by the contract and its CT-es.
    other_vehicle_type_ids: list[UUID] = Field(default_factory=list, max_length=5)
    membership_id: UUID
    carrier_branch_id: UUID
    freight_value: Money
    available_capacity: Quantity
    validity_date: date
    loading_availability: date
    notes: Note = ""


class ListFilters(Input):
    origin_location_id: UUID | None = None
    destination_location_id: UUID | None = None
    product_id: UUID | None = None
    packaging_id: UUID | None = None
    unit_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    route_id: UUID | None = None
    q: str = Field(default="", max_length=240)
    status: str | None = Field(default=None, max_length=20)
    company_id: UUID | None = None
    branch_id: UUID | None = None
    shipper_company_id: UUID | None = None
    created_by: UUID | None = None
    origin: str = Field(default="", max_length=240)
    destination: str = Field(default="", max_length=240)
    product: str = Field(default="", max_length=160)
    date_from: date | None = None
    date_to: date | None = None
    loading_from: date | None = None
    loading_to: date | None = None
    volume_min: Decimal | None = Field(default=None, ge=0)
    volume_max: Decimal | None = Field(default=None, ge=0)
    value_min: Decimal | None = Field(default=None, ge=0)
    value_max: Decimal | None = Field(default=None, ge=0)
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)

    @model_validator(mode="after")
    def ranges(self):
        for lower, upper in [
            ("date_from", "date_to"),
            ("loading_from", "loading_to"),
            ("volume_min", "volume_max"),
            ("value_min", "value_max"),
        ]:
            a, b = getattr(self, lower), getattr(self, upper)
            if a is not None and b is not None and a > b:
                raise ValueError("Intervalo de filtro inválido.")
        return self
