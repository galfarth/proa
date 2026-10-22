from typing import Literal
from uuid import UUID

from pydantic import Field, field_validator

from app.integrations.identifiers import cnpj
from app.schemas.quotation import Input


class CompanyInput(Input):
    legal_name: str = Field(min_length=2, max_length=200)
    trade_name: str = Field(min_length=2, max_length=160)
    tax_id: str
    company_type: Literal["SHIPPER", "CARRIER"]
    is_active: bool = True

    @field_validator("tax_id")
    @classmethod
    def tax_id_valid(cls, value):
        return cnpj(value)


class BranchInput(Input):
    code: str | None = Field(default=None, min_length=1, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    tax_id: str | None = None
    city: str = Field(min_length=2, max_length=120)
    state: str = Field(pattern=r"^[A-Z]{2}$")
    is_active: bool = True

    @field_validator("tax_id")
    @classmethod
    def tax_id_valid(cls, value):
        return cnpj(value) if value else None


class CompanyDetailsInput(Input):
    postal_code: str = Field(default="", pattern=r"^$|^\d{8}$")
    street: str = Field(default="", max_length=200)
    number: str = Field(default="", max_length=30)
    complement: str = Field(default="", max_length=120)
    district: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=120)
    state: str = Field(default="", pattern=r"^$|^[A-Z]{2}$")
    contact_name: str = Field(default="", max_length=160)
    contact_email: str = Field(default="", max_length=320)
    contact_phone: str = Field(default="", max_length=40)
    coverage_states: list[str] = Field(default_factory=list, max_length=27)
    vehicle_type_ids: list[UUID] = Field(default_factory=list, max_length=100)

    @field_validator("coverage_states")
    @classmethod
    def states_valid(cls, values):
        valid = set(
            (
                "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI "
                "RJ RN RS RO RR SC SP SE TO"
            ).split()
        )
        if any(v not in valid for v in values):
            raise ValueError("UF de cobertura inválida.")
        return sorted(set(values))

    @field_validator("contact_email")
    @classmethod
    def email_valid(cls, value):
        if value and ("@" not in value or " " in value):
            raise ValueError("E-mail inválido.")
        return value


class UserPatch(Input):
    display_name: str = Field(min_length=2, max_length=160)
    is_active: bool


class ProfilePatch(Input):
    display_name: str = Field(min_length=2, max_length=160)


class MembershipInput(Input):
    company_id: UUID
    branch_id: UUID | None = None
    is_active: bool = True
