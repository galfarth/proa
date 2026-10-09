from datetime import date
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator

Text = Annotated[str, Field(min_length=1, max_length=160)]
Positive = Annotated[float, Field(gt=0, allow_inf_nan=False)]


class FreightFeatures(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    date: date
    origin_city: Text
    origin_state: Annotated[str, Field(pattern=r"^[A-Z]{2}$")]
    destination_city: Text
    destination_state: Annotated[str, Field(pattern=r"^[A-Z]{2}$")]
    distance_km: Positive
    product: Text
    packaging: Text
    antt_cargo_type: Text
    volume_t: Positive
    vehicle_type: Text
    axle_count: int = Field(ge=2, le=20)
    diesel_price: Positive | None = None
    route_id: str | None = None
    carrier_anonymized: str | None = None
    sifreca_reference: Positive | None = None


class FreightRow(FreightFeatures):
    freight_total: Positive
    freight_per_ton: Positive

    @model_validator(mode="after")
    def coherent_price(self):
        if abs(self.freight_total / self.volume_t - self.freight_per_ton) > max(
            0.02, self.freight_per_ton * 0.01
        ):
            raise ValueError("Total, volume e preço/t inconsistentes (tolerância 1%).")
        return self
