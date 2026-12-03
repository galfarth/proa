from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.quotation import Input


class IssueCreate(Input):
    audit_item_id: UUID
    responsible_party: Literal["SHIPPER", "CARRIER"]
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "HIGH"
    due_date: date | None = None


class IssueAction(Input):
    action: Literal["ASSUME", "COMMENT", "RESOLVE", "CANCEL"]
    message: str = Field(default="", max_length=4000)


class IssueFilters(Input):
    status: Literal["OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED"] | None = None
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] | None = None
    responsible_party: Literal["SHIPPER", "CARRIER"] | None = None
    category: str | None = None
    source_type: Literal["AUDIT"] | None = None
    company_id: UUID | None = None
    branch_id: UUID | None = None
    date_from: date | None = None
    date_to: date | None = None
    due_before: date | None = None
    sort: str = Field(default="", max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class IssueContext(BaseModel):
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


class IssueEventOutput(BaseModel):
    id: UUID
    action: str
    message: str
    created_at: datetime
    actor: str


class IssueOutput(BaseModel):
    id: UUID
    code: str
    audit_id: UUID
    audit_item_id: UUID
    invoice_id: UUID
    invoice_number: str
    cte_id: UUID | None
    source_type: Literal["AUDIT"]
    source_id: UUID
    category: str
    title: str
    description: str
    context: IssueContext
    status: str
    severity: str
    responsible_party: str
    responsible_name: str | None
    due_date: date | None
    created_at: datetime
    resolved_at: datetime | None
    resolution: str
    can_manage: bool
    events: list[IssueEventOutput]


class IssuePage(BaseModel):
    summary: dict[str, int]
    items: list[IssueOutput]
    total: int
    page: int
    page_size: int
