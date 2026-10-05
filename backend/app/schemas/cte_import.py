from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.quotation import Input


class XmlFile(Input):
    filename: str = Field(min_length=1, max_length=240)
    xml: str = Field(min_length=1, max_length=2_000_000)


class ImportBatch(Input):
    company_id: UUID
    branch_id: UUID
    files: list[XmlFile] = Field(min_length=1, max_length=20)


class AssociationInput(Input):
    contract_id: UUID


class ImportOutput(BaseModel):
    id: UUID
    filename: str
    source: Literal["UPLOAD", "EMAIL"]
    status: str
    error: str
    parsed: dict
    cte_id: UUID | None
    created_at: datetime


class EmailSyncInput(Input):
    company_id: UUID
    branch_id: UUID
