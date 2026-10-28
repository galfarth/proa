"""Create isolated fictitious demo identities; never print credentials or tokens.

Development only. Adds new tenants; never edits existing operational records.
Private credentials are written outside Git with mode 0600 for the live runner.
"""

import json
import os
import secrets
from pathlib import Path
from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_engine
from app.models.company import Branch, Company, CompanyMembership
from app.models.user_profile import ProfileType, UserProfile

PRIVATE = Path(__file__).resolve().parents[2] / ".tmp/final-demo-private.json"


def save_private(data):
    PRIVATE.parent.mkdir(exist_ok=True)
    fd = os.open(PRIVATE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as stream:
        json.dump(data, stream, indent=2)


def main():
    settings = get_settings()
    if settings.app_env != "development" or not settings.supabase_admin_key:
        raise RuntimeError("A preparação requer ambiente development configurado.")
    if "onadhoczucasiejcvoui" not in (settings.supabase_url or ""):
        raise RuntimeError("Projeto diferente do desenvolvimento autorizado.")
    data = (
        json.loads(PRIVATE.read_text())
        if PRIVATE.exists()
        else {"run": "final20261027", "actors": {}}
    )
    key = settings.supabase_admin_key.get_secret_value()
    headers = {"apikey": key}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + key
    with httpx.Client(timeout=20) as client:
        for role in ["ADMIN", "SHIPPER", "CARRIER", "OTHER_SHIPPER"]:
            actor = data["actors"].setdefault(
                role,
                {
                    "email": f"proa.{data['run']}.{role.lower()}@example.test",
                    "password": secrets.token_urlsafe(28),
                },
            )
            save_private(data)
            if not actor.get("auth_user_id"):
                response = client.post(
                    settings.supabase_url + "/auth/v1/admin/users",
                    headers=headers,
                    json={
                        "email": actor["email"],
                        "password": actor["password"],
                        "email_confirm": True,
                    },
                )
                if response.is_error:
                    raise RuntimeError(
                        f"Conta demonstrativa recusada: HTTP {response.status_code}."
                    )
                actor["auth_user_id"] = response.json()["id"]
                save_private(data)
    with Session(get_engine()) as db:
        for role, actor in data["actors"].items():
            profile = db.scalar(
                select(UserProfile).where(
                    UserProfile.auth_user_id == UUID(actor["auth_user_id"])
                )
            )
            if profile is None:
                profile = UserProfile(
                    auth_user_id=UUID(actor["auth_user_id"]),
                    email=actor["email"],
                    display_name="Demonstração TCC " + role,
                    profile_type=ProfileType(
                        "SHIPPER" if role == "OTHER_SHIPPER" else role
                    ),
                )
                db.add(profile)
                db.flush()
            actor["profile_id"] = str(profile.id)
            if role != "ADMIN":
                name = "PROA DEMONSTRAÇÃO " + data["run"] + " " + role
                company = db.scalar(select(Company).where(Company.legal_name == name))
                if company is None:
                    company = Company(
                        legal_name=name,
                        trade_name=name,
                        company_type="CARRIER" if role == "CARRIER" else "SHIPPER",
                    )
                    db.add(company)
                    db.flush()
                    branch = Branch(
                        company_id=company.id,
                        name="Filial demonstrativa",
                        city="Joinville",
                        state="SC",
                    )
                    db.add(branch)
                    db.flush()
                    db.add(
                        CompanyMembership(
                            user_profile_id=profile.id,
                            company_id=company.id,
                            branch_id=branch.id,
                        )
                    )
                else:
                    branch = db.scalar(
                        select(Branch).where(Branch.company_id == company.id)
                    )
                actor.update(company_id=str(company.id), branch_id=str(branch.id))
        db.commit()
    save_private(data)
    print(
        json.dumps(
            {
                "status": "DEMO_PREPARED",
                "actors": len(data["actors"]),
                "tenants": 3,
                "credentials": "Arquivo ignorado, modo 0600; sem envio de e-mail.",
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Preparação interrompida:", type(error).__name__)
        raise SystemExit(1) from None
