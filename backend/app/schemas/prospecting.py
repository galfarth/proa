from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.quotation import Input


class ProspectFilters(Input):
    company_id: UUID
    branch_id: UUID
    origin: str = Field(default="", max_length=120)
    destination: str = Field(default="", max_length=120)
    origin_state: str = ""
    destination_state: str = ""
    product_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    capacity_min: Decimal | None = Field(default=None, gt=0)
    state: str = Field(default="", max_length=2)
    available_on: date | None = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)

    @field_validator("origin_state", "destination_state")
    @classmethod
    def valid_uf(cls, value: str) -> str:
        value = value.strip().upper()
        if value and value not in set(
            ("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR "
             "PE PI RJ RN RS RO RR SC SP SE TO").split()
        ):
            raise ValueError("UF inválida.")
        return value


class InviteCarrier(Input):
    carrier_company_id: UUID
