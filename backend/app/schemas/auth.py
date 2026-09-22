from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.models.user_profile import ProfileType


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    auth_user_id: UUID
    email: str
    display_name: str
    profile_type: ProfileType
    is_active: bool
