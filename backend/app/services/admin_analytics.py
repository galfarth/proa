"""Administrative aggregates; deliberately excludes private operational finances."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select

from app.models.administration import ActivityLog
from app.models.company import Company
from app.models.user_profile import UserProfile


def summary(db):
    def count(model, *conditions):
        return db.scalar(select(func.count()).select_from(model).where(*conditions))

    since = datetime.now(UTC) - timedelta(days=30)
    return {
        "companies": {
            "active": count(Company, Company.is_active.is_(True)),
            "inactive": count(Company, Company.is_active.is_(False)),
        },
        "users": {
            "active": count(UserProfile, UserProfile.is_active.is_(True)),
            "inactive": count(UserProfile, UserProfile.is_active.is_(False)),
        },
        "profiles": {
            profile.value: total
            for profile, total in db.execute(
                select(UserProfile.profile_type, func.count()).group_by(
                    UserProfile.profile_type
                )
            )
        },
        "recorded_events": dict(
            db.execute(
                select(ActivityLog.resource_type, func.count())
                .where(ActivityLog.created_at >= since)
                .group_by(ActivityLog.resource_type)
            ).all()
        ),
        "event_period_days": 30,
        "limitations": [
            "Eventos registrados não medem acessos ou toda a utilização do sistema.",
            "Convites, último acesso e erros: sem base persistida para indicadores.",
            "Valores financeiros privados não integram este resumo administrativo.",
        ],
    }
