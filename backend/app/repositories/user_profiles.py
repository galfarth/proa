from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user_profile import UserProfile


def find_by_auth_user_id(session: Session, auth_user_id: UUID) -> UserProfile | None:
    return session.scalar(
        select(UserProfile).where(UserProfile.auth_user_id == auth_user_id)
    )
