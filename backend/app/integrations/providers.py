"""Public provider adapters. Only allowlisted fields leave this boundary."""

import re
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Protocol

import httpx
from pydantic import BaseModel, ConfigDict, Field

from app.integrations.identifiers import cnpj, postal_code


class LookupData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    provider: str
    postal_code: str = ""
    street: str = Field(default="", max_length=200)
    district: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=120)
    state: str = Field(default="", max_length=2)
    legal_name: str = Field(default="", max_length=200)
    trade_name: str = Field(default="", max_length=160)
    number: str = Field(default="", max_length=30)
    complement: str = Field(default="", max_length=120)
    tax_id: str = ""
    contact_phone: str = Field(default="", max_length=30)
    contact_email: str = Field(default="", max_length=320)


class ProviderFailure(Exception):
    def __init__(self, status=503, retry_after=0):
        self.status = status
        self.retry_after = retry_after


class Provider(Protocol):
    name: str

    def lookup(self, value: str) -> LookupData: ...


def fetch(url: str) -> dict:
    # No credentials, redirects, arbitrary URLs or automatic retries.
    with httpx.Client(
        timeout=httpx.Timeout(3, connect=1), follow_redirects=False
    ) as client:
        response = client.get(url, headers={"Accept": "application/json"})
    if response.status_code == 404:
        raise ProviderFailure(404)
    if response.status_code == 429:
        try:
            retry = int(response.headers.get("Retry-After", "60"))
        except ValueError:
            try:
                until = parsedate_to_datetime(response.headers["Retry-After"])
                retry = int((until - datetime.now(UTC)).total_seconds())
            except (ValueError, TypeError, KeyError, OverflowError):
                retry = 60
        raise ProviderFailure(503, max(60, retry))
    if response.status_code != 200:
        raise ProviderFailure()
    data = response.json()
    if not isinstance(data, dict):
        raise ProviderFailure()
    return data


def string(data: dict, key: str) -> str:
    value = data.get(key)
    return str(value).strip() if isinstance(value, (str, int)) else ""


@dataclass(frozen=True)
class BrasilPostalCode:
    name: str = "BrasilAPI CEP"

    def lookup(self, value: str) -> LookupData:
        d = fetch(f"https://brasilapi.com.br/api/cep/v2/{value}")
        if (
            postal_code(string(d, "cep")) != value
            or not d.get("city")
            or not d.get("state")
        ):
            raise ProviderFailure()
        return LookupData(
            provider=self.name,
            postal_code=value,
            street=string(d, "street"),
            district=string(d, "neighborhood"),
            city=string(d, "city"),
            state=string(d, "state"),
        )


@dataclass(frozen=True)
class ViaPostalCode:
    name: str = "ViaCEP"

    def lookup(self, value: str) -> LookupData:
        d = fetch(f"https://viacep.com.br/ws/{value}/json/")
        if d.get("erro") in (True, "true"):
            raise ProviderFailure(404)
        if (
            postal_code(string(d, "cep")) != value
            or not d.get("localidade")
            or not d.get("uf")
        ):
            raise ProviderFailure()
        return LookupData(
            provider=self.name,
            postal_code=value,
            street=string(d, "logradouro"),
            district=string(d, "bairro"),
            city=string(d, "localidade"),
            state=string(d, "uf"),
        )


@dataclass(frozen=True)
class BrasilCompany:
    name: str = "BrasilAPI CNPJ"

    def lookup(self, value: str) -> LookupData:
        d = fetch(f"https://brasilapi.com.br/api/cnpj/v1/{value}")
        if cnpj(string(d, "cnpj")) != value or not d.get("razao_social"):
            raise ProviderFailure()
        street = " ".join(
            filter(
                None,
                [string(d, "descricao_tipo_de_logradouro"), string(d, "logradouro")],
            )
        )
        try:
            cep = postal_code(string(d, "cep"))
        except ValueError:
            cep = ""  # Optional/foreign address must not hide valid company data.
        phone = re.sub(r"\D", "", string(d, "ddd_telefone_1"))
        if len(phone) not in {10, 11}:
            phone = ""
        email = string(d, "email")
        if len(email) > 320 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            email = ""
        return LookupData(
            provider=self.name,
            tax_id=value,
            legal_name=string(d, "razao_social"),
            trade_name=string(d, "nome_fantasia"),
            postal_code=cep,
            street=street,
            number=string(d, "numero"),
            complement=string(d, "complemento"),
            district=string(d, "bairro"),
            city=string(d, "municipio"),
            state=string(d, "uf"),
            contact_phone=phone,
            contact_email=email,
        )
