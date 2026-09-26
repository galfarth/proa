"""Explicit, idempotent company setup for the two existing development profiles.

Run from backend: .venv/bin/python -m scripts.seed_quotation_dev
Does not create Auth users, demands, bids or proposals.
"""

from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_database_url, get_engine
from app.models.company import Branch, Company, CompanyMembership
from app.models.user_profile import UserProfile


def seed() -> None:
    if get_settings().app_env != "development":
        raise RuntimeError("Development environment required")
    url = get_database_url()
    if "onadhoczucasiejcvoui" not in ((url.host or "") + (url.username or "")):
        raise RuntimeError("Unexpected project")
    with Session(get_engine()) as db, db.begin():
        for role, auth_id, label in [
            ("SHIPPER", "320c42a5-54bb-47fe-aa7b-638f2cae7fc5", "Embarcador"),
            ("CARRIER", "9265c71b-d60b-42f3-a6ff-ac8d675a8cbe", "Transportadora"),
        ]:
            profile = db.scalar(
                select(UserProfile).where(UserProfile.auth_user_id == UUID(auth_id))
            )
            if (
                not profile
                or profile.profile_type.value != role
                or not profile.is_active
            ):
                raise RuntimeError("Expected active development profile missing")
            company_id = uuid5(NAMESPACE_URL, f"proa:dev:company:{role}")
            branch_id = uuid5(NAMESPACE_URL, f"proa:dev:branch:{role}")
            membership_id = uuid5(NAMESPACE_URL, f"proa:dev:membership:{role}")
            company = db.get(Company, company_id)
            if not company:
                db.add(
                    Company(
                        id=company_id,
                        company_type=role,
                        legal_name=f"PROA Desenvolvimento — {label}",
                        trade_name=f"PROA Desenvolvimento — {label}",
                    )
                )
                db.flush()
            elif company.company_type != role:
                raise RuntimeError("Existing company mismatch")
            branch = db.get(Branch, branch_id)
            if not branch:
                db.add(
                    Branch(
                        id=branch_id,
                        company_id=company_id,
                        name="Filial de desenvolvimento — Joinville",
                        city="Joinville",
                        state="SC",
                    )
                )
                db.flush()
            elif branch.company_id != company_id:
                raise RuntimeError("Existing branch mismatch")
            member = db.get(CompanyMembership, membership_id)
            if not member:
                db.add(
                    CompanyMembership(
                        id=membership_id,
                        user_profile_id=profile.id,
                        company_id=company_id,
                        branch_id=branch_id,
                    )
                )
            elif (
                member.user_profile_id != profile.id or member.company_id != company_id
            ):
                raise RuntimeError("Existing membership mismatch")
    print("Development companies, branches and memberships ready (2 of each).")


if __name__ == "__main__":
    try:
        seed()
    except Exception as error:
        print(f"Seed failed: {type(error).__name__}")
        raise SystemExit(1) from None
