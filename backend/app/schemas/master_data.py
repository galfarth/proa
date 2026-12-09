"""Typed resource contracts; company scope is not editable."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    field_validator,
    model_validator,
)

from app.domain.vehicle_payload import plausible_payload_range, typical_payload

Code = Annotated[str, Field(min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_.-]+$")]
Name = Annotated[str, Field(min_length=1, max_length=160)]
Description = Annotated[str, Field(max_length=4000)]


class NamedInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    # Accepted only for compatibility with old clients; services ignore it on
    # create and reject changes on update. Codes are allocated server-side.
    code: Code | None = None
    name: Name
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def canonical_code(cls, value: str | None) -> str | None:
        return value.upper() if value is not None else None


class PrivateInput(NamedInput):
    company_id: UUID


class LocationInput(PrivateInput):
    location_type: Literal[
        "CUSTOMER", "WAREHOUSE", "FACTORY", "PORT", "FARM", "BRANCH", "OTHER"
    ]
    tax_id: Annotated[str, Field(max_length=20)] | None = None
    postal_code: Annotated[str, Field(max_length=20)] = ""
    street: Annotated[str, Field(max_length=200)] = ""
    number: Annotated[str, Field(max_length=30)] = ""
    complement: Annotated[str, Field(max_length=120)] = ""
    district: Annotated[str, Field(max_length=120)] = ""
    city: Annotated[str, Field(max_length=120)] = ""
    state: Annotated[str, Field(max_length=2)] = ""
    country: Annotated[str, Field(min_length=2, max_length=2)] = "BR"
    latitude: (
        Annotated[Decimal, Field(ge=-90, le=90, max_digits=9, decimal_places=6)] | None
    ) = None
    longitude: (
        Annotated[Decimal, Field(ge=-180, le=180, max_digits=9, decimal_places=6)]
        | None
    ) = None
    contact_name: Annotated[str, Field(max_length=160)] | None = None
    contact_phone: Annotated[str, Field(max_length=30)] | None = None


class PackagingInput(PrivateInput):
    description: Description = ""
    packaging_kind: Literal["UNITIZED", "BULK", "UNKNOWN"] = "UNKNOWN"
    nominal_weight_kg: Decimal | None = Field(
        default=None, gt=0, max_digits=14, decimal_places=3
    )
    count_unit_symbol: Annotated[str, Field(max_length=10)] | None = None
    measurement_dimension: Literal["MASS", "VOLUME", "COUNT", "OTHER"] = "MASS"
    nominal_capacity: Decimal | None = Field(
        default=None, gt=0, max_digits=14, decimal_places=3
    )
    capacity_unit_symbol: Annotated[str, Field(max_length=10)] | None = None

    @model_validator(mode="after")
    def validate_conversion_metadata(self):
        if self.packaging_kind == "UNITIZED" and self.measurement_dimension == "MASS":
            if self.nominal_weight_kg is None or not self.count_unit_symbol:
                raise ValueError(
                    "Embalagem unitizada exige peso nominal e unidade de contagem."
                )
        elif (
            self.packaging_kind == "UNITIZED" and self.measurement_dimension == "VOLUME"
        ):
            if self.nominal_capacity is None or not self.capacity_unit_symbol:
                raise ValueError(
                    "Embalagem volumétrica exige capacidade e unidade de volume."
                )
            if self.nominal_weight_kg is not None:
                raise ValueError(
                    "Embalagem volumétrica não pode presumir peso nominal."
                )
        elif self.nominal_weight_kg is not None:
            raise ValueError(
                "Peso nominal somente pode ser informado para embalagem unitizada."
            )
        if self.measurement_dimension != "VOLUME" and (
            self.nominal_capacity is not None or self.capacity_unit_symbol is not None
        ):
            raise ValueError("Capacidade volumétrica exige dimensão VOLUME.")
        return self


class ProductInput(PrivateInput):
    description: Description = ""
    default_unit_id: UUID | None = None
    default_packaging_id: UUID | None = None
    compatible_packaging_ids: list[UUID] = Field(default_factory=list)
    density_kg_per_l: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=6
    )
    density_status: Literal["PENDING", "CONFIRMED"] = "PENDING"
    density_source: str = Field(default="", max_length=2000)

    @model_validator(mode="before")
    @classmethod
    def derive_density_status(cls, data):
        # The status is not chosen by the user: an informed density (with its
        # source) is what enables litre/mass conversion.
        if isinstance(data, dict):
            density = data.get("density_kg_per_l")
            data = data | {
                "density_status": "PENDING" if density in (None, "") else "CONFIRMED"
            }
        return data

    @model_validator(mode="after")
    def validate_density(self):
        if self.density_kg_per_l is not None and not self.density_source.strip():
            raise ValueError("Informe a fonte da densidade.")
        return self


class UnitInput(NamedInput):
    symbol: Annotated[str, Field(min_length=1, max_length=20)]
    measurement_dimension: Literal["MASS", "COUNT", "VOLUME", "OTHER"]
    decimal_precision: int = Field(default=3, ge=0, le=6)


class VehicleTypeInput(NamedInput):
    description: Description = ""
    category: Literal["LIGHT", "RIGID", "TRACTOR", "COMBINATION"] = "RIGID"
    axle_count: int | None = Field(default=None, ge=2, le=12)


class RouteInput(PrivateInput):
    origin_location_id: UUID
    destination_location_id: UUID
    distance_km: (
        Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=3)] | None
    ) = None


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    created_at: datetime
    updated_at: datetime


class LocationOutput(LocationInput, Output):
    code: str
    created_by: UUID


class PackagingOutput(PackagingInput, Output):
    code: str
    created_by: UUID


class ProductOutput(ProductInput, Output):
    code: str
    created_by: UUID


class UnitOutput(UnitInput, Output):
    code: str


class VehicleTypeOutput(VehicleTypeInput, Output):
    code: str

    # The same plausible range the API enforces, so forms can guide the user.
    @computed_field
    @property
    def typical_payload_t(self) -> Decimal | None:
        return typical_payload(self)

    @computed_field
    @property
    def payload_min_t(self) -> Decimal:
        return plausible_payload_range(self)[0]

    @computed_field
    @property
    def payload_max_t(self) -> Decimal:
        return plausible_payload_range(self)[1]


class RouteOutput(RouteInput, Output):
    code: str
    created_by: UUID


class CatalogFilters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    q: str = Field(default="", max_length=200)
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)
    active: bool | None = None
    company_id: UUID | None = None
    branch_id: UUID | None = None
    context: Literal["opportunities", "proposals"] | None = None
    origin_location_id: UUID | None = None
    destination_location_id: UUID | None = None
    # Who the place belongs to, for the origin and destination of a demand.
    location_kind: Literal["CUSTOMER", "SUPPLIER", "WAREHOUSE", "OTHER"] | None = None


class CatalogPage[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int


class VehicleImplementInput(NamedInput):
    pass


class VehicleImplementOutput(VehicleImplementInput, Output):
    code: str
