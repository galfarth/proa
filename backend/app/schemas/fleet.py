from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import Field, field_validator, model_validator

from app.schemas.quotation import Input


class CapabilityInput(Input):
    vehicle_type_id: UUID
    implement_id: UUID | None = None
    ownership: Literal["OWN", "AGGREGATED", "OUTSOURCED"]
    capacity_t: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    axle_count: int | None = Field(default=None, ge=1, le=30)
    axle_configuration: str = Field(default="", max_length=60)
    body_type: str = Field(default="", max_length=100)
    restrictions: str = Field(default="", max_length=2000)
    available_from: date | None = None
    available_until: date | None = None
    is_active: bool = True

    @model_validator(mode="after")
    def dates(self):
        if (
            self.available_from
            and self.available_until
            and self.available_until < self.available_from
        ):
            raise ValueError("Fim da disponibilidade deve ser posterior ao início.")
        return self


class VehicleInput(Input):
    capability_id: UUID
    plate: str = Field(pattern=r"^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$")
    description: str = Field(default="", max_length=200)
    is_available: bool = True
    is_active: bool = True

    @field_validator("plate", mode="before")
    @classmethod
    def normalize_plate(cls, value):
        return (
            value.replace("-", "").replace(" ", "").upper()
            if isinstance(value, str)
            else value
        )
