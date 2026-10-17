from typing import Literal
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.quotation import Input


class InvitationInput(Input):
    email: str = Field(
        min_length=3, max_length=320, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
    )
    display_name: str = Field(min_length=2, max_length=160)
    profile_type: Literal["SHIPPER", "CARRIER"]
    company_id: UUID
    branch_id: UUID | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.lower()
