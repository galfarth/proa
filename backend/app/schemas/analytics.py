from datetime import date
from uuid import UUID

from pydantic import Field, model_validator

from app.schemas.quotation import Input


class AnalyticsFilters(Input):
    company_id: UUID
    branch_id: UUID
    date_from: date
    date_to: date
    carrier_company_id: UUID | None = None
    origin: str = Field(default="", max_length=120)
    destination: str = Field(default="", max_length=120)
    vehicle_type_id: UUID | None = None
    pricing_basis: str = Field(default="", pattern="^$|^(TOTAL|PER_TON|PER_TRIP)$")

    contract_status: str = Field(
        default="", pattern="^$|^(DRAFT|ACTIVE|COMPLETED|CANCELLED|EXPIRED)$"
    )
    invoice_status: str = Field(
        default="",
        pattern="^$|^(DRAFT|SUBMITTED|UNDER_AUDIT|APPROVED_FOR_PAYMENT|DIVERGENT|PAID|CANCELLED)$",
    )

    @model_validator(mode="after")
    def period(self):
        if not 0 <= (self.date_to - self.date_from).days <= 365:
            raise ValueError(
                "Selecione um período de até 366 dias, em ordem cronológica."
            )
        return self
