from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class FloorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    table: Literal["A", "B", "C", "D"]
    cargo_type: str = Field(min_length=1, max_length=100)
    axle_count: int = Field(ge=2, le=9)
    distance_km: Decimal = Field(gt=0, le=100000, max_digits=10, decimal_places=3)
    operation_date: date
    distance_source: Literal["CONFIRMED_ROUTE", "MANUAL_CONFIRMED"]
    vehicle_type: str = Field(min_length=1, max_length=160)
    classification_confirmed: Literal[True]


class FloorResult(BaseModel):
    parameters: FloorRequest
    CCD: Decimal
    CC: Decimal
    displacement_cost: Decimal
    floor_total: Decimal
    regulation: str
    effective_from: date
    source: str
    diesel_reference_price: Decimal
    exclusions: str
