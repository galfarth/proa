import logging
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.jwt import (
    IdentityProviderUnavailable,
    InvalidAccessToken,
    get_jwt_verifier,
)
from app.db.session import get_db_session
from app.models.user_profile import ProfileType, UserProfile
from app.repositories.user_profiles import find_by_auth_user_id

logger = logging.getLogger(__name__)
bearer = HTTPBearer(auto_error=False)


def unauthorized() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail="Sessão inválida ou expirada.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_auth_user_id(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> UUID:
    if credentials is None:
        raise unauthorized()
    if not settings.supabase_url:
        raise HTTPException(503, "Autenticação indisponível.")
    try:
        return get_jwt_verifier(settings.supabase_url).verify(credentials.credentials)
    except InvalidAccessToken:
        raise unauthorized() from None
    except IdentityProviderUnavailable:
        raise HTTPException(503, "Autenticação temporariamente indisponível.") from None


def get_current_profile(
    auth_user_id: Annotated[UUID, Depends(get_auth_user_id)],
    session: Annotated[Session, Depends(get_db_session)],
) -> UserProfile:
    try:
        profile = find_by_auth_user_id(session, auth_user_id)
    except SQLAlchemyError as error:
        # Do not log SQL, parameters, connection URLs or personal profile data.
        cause = getattr(error, "orig", error)
        logger.warning(
            "Profile query unavailable: %s, SQLSTATE=%s",
            type(cause).__name__,
            getattr(cause, "sqlstate", None),
        )
        raise HTTPException(503, "Não foi possível consultar o perfil.") from None
    if profile is None:
        raise HTTPException(
            403, "Usuário sem perfil de acesso. Contate o administrador."
        )
    if not profile.is_active:
        raise HTTPException(403, "Usuário inativo. Contate o administrador.")
    return profile


def require_profile_types(*allowed: ProfileType):
    """Reusable server-side guard for future profile-specific domain endpoints."""

    def dependency(
        profile: Annotated[UserProfile, Depends(get_current_profile)],
    ) -> UserProfile:
        if profile.profile_type not in allowed:
            raise HTTPException(403, "Perfil sem permissão para esta operação.")
        return profile

    return dependency
