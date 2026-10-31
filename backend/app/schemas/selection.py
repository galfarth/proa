from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.quotation_output import BidOutput, ProposalOutput


class SelectInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    bid_id: UUID
    justification: str = Field(min_length=1, max_length=4000)


class ReverseInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reason: str = Field(min_length=1, max_length=4000)


class SelectionOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    bid_id: UUID
    proposal_id: UUID
    selected_by: UUID
    selected_at: datetime
    justification: str
    decision_snapshot: dict
    reversed_at: datetime | None
    reversed_by: UUID | None
    reversal_reason: str | None
    created_at: datetime


class DirectContractSummary(BaseModel):
    id: UUID
    contract_number: str
    carrier_name: str
    freight_value: str


class SelectionHistory(BaseModel):
    active: SelectionOutput | None
    history: list[SelectionOutput]
    can_reverse: bool
    direct_contract: DirectContractSummary | None = None


class ComparisonProposal(ProposalOutput):
    difference_from_lowest: str | None
    is_lowest_price: bool
    is_price_tied: bool
    is_highest_capacity: bool
    expires_first: bool
    is_expired: bool
    can_select: bool


class ComparisonOutput(BaseModel):
    bid: BidOutput
    lowest_price: str | None
    proposals: list[ComparisonProposal]
