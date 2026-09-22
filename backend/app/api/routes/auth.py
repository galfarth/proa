from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.dependencies.auth import get_current_profile
from app.models.user_profile import UserProfile
from app.schemas.auth import UserProfileResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=UserProfileResponse)
def me(
    response: Response,
    profile: Annotated[UserProfile, Depends(get_current_profile)],
) -> UserProfile:
    response.headers["Cache-Control"] = "no-store"
    return profile
