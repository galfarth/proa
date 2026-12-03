from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.domain.antt.schemas import FloorRequest
from app.schemas.quotation import Input

Entity = Literal[
    "DEMAND", "BID", "PROPOSAL", "CONTRACT", "CTE", "INVOICE", "AUDIT", "ISSUE"
]
Word = Annotated[str, Field(min_length=1, max_length=40)]


class ChatPlan(Input):
    """What a question asks for. It never carries tenant, permissions or SQL."""

    entity: Entity
    operation: Literal[
        "LIST", "COUNT", "SUM", "AVERAGE", "HIGHEST", "LOWEST", "LATEST", "GROUP"
    ] = "LIST"
    measure: Literal["VALUE", "VOLUME"] = "VALUE"
    group_by: Literal["PARTY", "STATUS", "ROUTE", "PRODUCT"] | None = None
    status: Annotated[str, Field(max_length=20)] | None = None
    critical: bool = False
    date_field: Literal["CREATED", "DUE"] = "CREATED"
    date_from: date | None = None
    date_to: date | None = None
    code: Annotated[str, Field(max_length=40)] | None = None
    # Words that must appear in the party, route or product of the record.
    text: Annotated[list[Word], Field(max_length=8)] = []


class ChatInput(Input):
    use_ai: bool = False
    message: str = Field(min_length=1, max_length=1500)
    company_id: UUID
    branch_id: UUID
    antt: FloorRequest | None = None
    origin: str = Field(default="", max_length=120)
    destination: str = Field(default="", max_length=120)
    # The plan of the previous answer, so "e ontem?" continues the conversation.
    context: ChatPlan | None = None
