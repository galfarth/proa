from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.schemas.quotation import Input


class AuditRun(Input):
    request_id: UUID


class AuditFilters(Input):
    company_id: UUID | None = None
    branch_id: UUID | None = None
    carrier_company_id: UUID | None = None
    responsible_id: UUID | None = None
    status: Literal["PENDING", "UNDER_REVIEW", "APPROVED", "DIVERGENT"] | None = None
    classification: str | None = None
    date_from: date | None = None
    date_to: date | None = None
    impact_min: Decimal | None = Field(default=None, ge=0)
    impact_max: Decimal | None = Field(default=None, ge=0)
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)

    @model_validator(mode="after")
    def ordered_ranges(self):
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("Período de análise inválido.")
        if (
            self.impact_min is not None
            and self.impact_max is not None
            and self.impact_min > self.impact_max
        ):
            raise ValueError("Faixa de impacto inválida.")
        return self


class AuditItemOutput(BaseModel):
    classification: str
    title: str
    expected_data: str
    actual_data: str
    difference: str | None
    severity: str
    suggested_responsible_party: str | None
    resolution_guidance: str
    impact: str
    contract_id: UUID | None
    cte_number: str | None
    calculation_basis: str

    id: UUID
    cte_id: UUID | None
    rule: str
    passed: bool
    blocking: bool
    description: str
    expected_value: str | None
    actual_value: str | None


class AuditOutput(BaseModel):
    id: UUID
    code: str
    invoice_id: UUID
    invoice_number: str
    carrier_name: str
    status: str
    charged_value: str
    expected_value: str | None
    difference: str | None
    responsible_name: str
    divergence_count: int
    cte_count: int
    created_at: datetime
    approved_at: datetime | None
    is_latest: bool
    can_approve: bool
    items: list[AuditItemOutput]


class AuditSummary(BaseModel):
    under_review: int
    divergent: int
    approved_month: int
    unknown_impact: int
    financial_impact: str


class AuditPage(BaseModel):
    items: list[AuditOutput]
    total: int
    counts: dict[str, int]
    page: int
    page_size: int
    summary: AuditSummary
