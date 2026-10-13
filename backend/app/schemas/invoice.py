from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.schemas.cte import CteOutput
from app.schemas.quotation import Input


class InvoiceInput(Input):
    request_id: UUID
    notes: str = Field(default="", max_length=4000)
    due_date: date
    cte_ids: list[UUID] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def coherent(self):
        if len(set(self.cte_ids)) != len(self.cte_ids):
            raise ValueError("CT-e repetido.")
        return self


class InvoiceTransition(Input):
    status: Literal["SUBMITTED", "CANCELLED"]


class InvoiceFilters(Input):
    q: str = Field(default="", max_length=240)
    company_id: UUID | None = None
    branch_id: UUID | None = None
    carrier_company_id: UUID | None = None
    status: str | None = None
    date_from: date | None = None
    date_to: date | None = None
    due_from: date | None = None
    due_to: date | None = None
    cte_validation_status: str | None = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class InvoiceOutput(BaseModel):
    id: UUID
    company_id: UUID
    branch_id: UUID
    carrier_company_id: UUID
    carrier_name: str
    company_name: str
    carrier_branch_id: UUID
    notes: str
    submitted_at: datetime | None
    invoice_number: str
    issue_date: date
    due_date: date
    total_value: str
    ctes_total: str
    difference: str
    status: str
    cte_count: int
    ctes: list[CteOutput]
    created_at: datetime
    updated_at: datetime


class InvoiceCorrectionInput(Input):
    reason: str = Field(min_length=3, max_length=4000)
