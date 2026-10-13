from uuid import UUID

from pydantic import Field

from app.domain.antt.schemas import FloorRequest
from app.schemas.quotation import Input


class ChatInput(Input):
    use_ai: bool = False
    message: str = Field(min_length=1, max_length=1500)
    company_id: UUID
    branch_id: UUID
    antt: FloorRequest | None = None
    origin: str = Field(default="", max_length=120)
    destination: str = Field(default="", max_length=120)
