"""Authenticated public lookups; they never mutate operational records."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.api.dependencies.auth import get_current_profile
from app.integrations import identifiers
from app.integrations.municipalities import find_municipalities
from app.integrations.providers import LookupData
from app.integrations.service import service
from app.models.user_profile import UserProfile

Current = Annotated[UserProfile, Depends(get_current_profile)]

router = APIRouter(prefix="/integrations", tags=["integrations"])


def lookup(kind, value, profile, response):
    try:
        normalized = (
            identifiers.postal_code(value)
            if kind == "postal-code"
            else identifiers.cnpj(value)
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    response.headers["Cache-Control"] = "no-store"
    return service.lookup(kind, normalized, str(profile.id))


@router.get("/postal-code/{cep}", response_model=LookupData)
def postal_code(cep: str, profile: Current, response: Response):
    return lookup("postal-code", cep, profile, response)


@router.get("/cnpj/{cnpj}", response_model=LookupData)
def company(cnpj: str, profile: Current, response: Response):
    return lookup("cnpj", cnpj, profile, response)


@router.get("/municipalities")
def municipalities(
    profile: Current,
    response: Response,
    query: str = Query(min_length=2, max_length=100),
    state: str | None = Query(default=None, min_length=2, max_length=2),
):
    """Search the official IBGE municipality registry for operation endpoints."""
    try:
        items = find_municipalities(query, state)
    except (OSError, ValueError, TimeoutError):
        raise HTTPException(
            503,
            "O cadastro oficial do IBGE está indisponível. Tente novamente mais tarde.",
        ) from None
    response.headers["Cache-Control"] = "private, max-age=3600"
    return {"source": "IBGE — API de Localidades", "items": items}
