from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import Field

from app.schemas.quotation import Input


class ProspectFilters(Input):
    company_id: UUID
    branch_id: UUID
    origin: str = Field(default="", max_length=120)
    destination: str = Field(default="", max_length=120)
    product_id: UUID | None = None
    vehicle_type_id: UUID | None = None
    capacity_min: Decimal | None = Field(default=None, gt=0)
    state: str = Field(default="", max_length=2)
    available_on: date | None = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class InviteCarrier(Input):
    carrier_company_id: UUID
