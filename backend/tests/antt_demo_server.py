"""Loopback-only integration with real ANTT coefficients and fixture identity.

Never imported by production. The database path and token must be supplied by
Playwright; no hosted database is opened or modified.
"""

import os
from pathlib import Path
from typing import Annotated
from uuid import UUID

import uvicorn
from fastapi import FastAPI, Header, HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.routes import intelligence
from app.db.base import Base
from app.db.session import get_db_session
from app.domain.antt.importing import import_release
from app.models.company import Branch, Company, CompanyMembership
from app.models.user_profile import ProfileType, UserProfile

TOKEN = os.environ["PROA_ANTT_TEST_TOKEN"]
engine = create_engine(
    "sqlite:///" + os.environ["PROA_ANTT_TEST_DB"],
    connect_args={"check_same_thread": False},
)
Base.metadata.create_all(engine)
profile_id = UUID("11111111-1111-4111-8111-111111111111")
company_id = UUID("11111111-0000-4000-8000-000000000001")
branch_id = UUID("33333333-0000-4000-8000-000000000001")
with Session(engine) as db:
    db.add(
        UserProfile(
            id=profile_id,
            auth_user_id=profile_id,
            email="fixture@example.test",
            display_name="UI fixture",
            profile_type=ProfileType.SHIPPER,
            is_active=True,
        )
    )
    db.add(
        Company(
            id=company_id,
            company_type="SHIPPER",
            legal_name="UI fixture",
            trade_name="UI fixture",
            is_active=True,
        )
    )
    db.flush()
    db.add(
        Branch(
            id=branch_id,
            company_id=company_id,
            name="Matriz",
            city="Joinville",
            state="SC",
            is_active=True,
        )
    )
    db.flush()
    db.add(
        CompanyMembership(
            user_profile_id=profile_id,
            company_id=company_id,
            branch_id=branch_id,
            is_active=True,
        )
    )
    import_release(db, Path("app/domain/antt/coefficients/2026-09-30.json"))
    db.commit()

app = FastAPI()


def fixture_profile(authorization: Annotated[str | None, Header()] = None):
    if authorization != "Bearer " + TOKEN:
        raise HTTPException(401)
    with Session(engine) as db:
        return db.get(UserProfile, profile_id)


def session():
    with Session(engine) as db:
        yield db


app.dependency_overrides[intelligence.Shipper.__metadata__[0].dependency] = (
    fixture_profile
)
app.dependency_overrides[get_db_session] = session
app.include_router(intelligence.router, prefix="/api/v1")


@app.get("/health")
def health(authorization: Annotated[str | None, Header()] = None):
    if authorization != "Bearer " + TOKEN:
        raise HTTPException(401)
    return {
        "status": "ANTT_TEST_HARNESS",
        "identity": "fixture",
        "coefficients": "real",
    }


if __name__ == "__main__":
    uvicorn.run(
        app,
        host="127.0.0.1",
        port=int(os.environ["PROA_ANTT_TEST_PORT"]),
        log_level="warning",
    )
