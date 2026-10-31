"""Loopback-only presentation-flow harness. All identities/data are fixtures.

Overrides exist only in this test module, never in the deployed app.
Real FastAPI routes, services, constraints and persistence are exercised.
"""

import os
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID, uuid4

import uvicorn
from fastapi import Header, HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.dependencies.auth import get_current_profile
from app.core.config import Settings
from app.db.base import Base
from app.db.session import get_db_session
from app.main import create_app
from app.models.company import Branch, Company, CompanyMembership
from app.models.quotation import Bid, BidCarrier, Demand
from app.models.user_profile import ProfileType, UserProfile

TOKEN = os.environ["PROA_DIRECT_TEST_TOKEN"]
engine = create_engine(
    "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
)
Base.metadata.create_all(engine)
profiles = {}
with Session(engine) as db:
    companies, branches = {}, {}
    for role in ["SHIPPER", "CARRIER"]:
        profile = UserProfile(
            auth_user_id=uuid4(),
            email=role.lower() + "@example.test",
            display_name="Teste " + role,
            profile_type=ProfileType(role),
            is_active=True,
        )
        company = Company(
            company_type=role,
            legal_name="Empresa de teste " + role,
            trade_name="Transportadora de teste"
            if role == "CARRIER"
            else "Embarcador de teste",
        )
        db.add_all([profile, company])
        db.flush()
        branch = Branch(
            company_id=company.id, name="Matriz", city="Joinville", state="SC"
        )
        db.add(branch)
        db.flush()
        db.add(
            CompanyMembership(
                user_profile_id=profile.id, company_id=company.id, branch_id=branch.id
            )
        )
        profiles[role], companies[role], branches[role] = (
            profile.id,
            company.id,
            branch.id,
        )
    today = datetime.now(UTC).date()
    demand = Demand(
        id=UUID("aaaaaaaa-0000-4000-8000-000000000001"),
        company_id=companies["SHIPPER"],
        branch_id=branches["SHIPPER"],
        created_by=profiles["SHIPPER"],
        origin="São Francisco do Sul/SC",
        destination="Campo Verde/MT",
        product="KCL",
        packaging="Big Bag",
        volume=96,
        unit="t",
        loading_date=today + timedelta(days=10),
        loading_end_date=today + timedelta(days=11),
        payment_terms="30 dias após entrega",
        status="QUOTATION",
    )
    db.add(demand)
    db.flush()
    bid = Bid(
        id=UUID("bbbbbbbb-0000-4000-8000-000000000001"),
        demand_id=demand.id,
        round_number=1,
        status="OPEN",
        pricing_basis="PER_TON",
        quotation_mode="SEALED",
        procurement_type="SPOT",
        publication_date=datetime.now(UTC),
        deadline=datetime.now(UTC) + timedelta(days=2),
        created_by=profiles["SHIPPER"],
    )
    db.add(bid)
    db.flush()
    db.add(BidCarrier(bid_id=bid.id, carrier_company_id=companies["CARRIER"]))
    db.commit()

app = create_app(Settings(_env_file=None))


def session():
    with Session(engine) as db:
        yield db


def profile(
    authorization: Annotated[str | None, Header()] = None,
    x_fixture_role: Annotated[str, Header()] = "SHIPPER",
):
    if authorization != "Bearer " + TOKEN or x_fixture_role not in profiles:
        raise HTTPException(401)
    with Session(engine) as db:
        return db.get(UserProfile, profiles[x_fixture_role])


app.dependency_overrides[get_db_session] = session
app.dependency_overrides[get_current_profile] = profile


@app.get("/test-health")
def health():
    return {
        "status": "TEST_HARNESS",
        "data": "fixtures",
        "authentication": "test override",
    }


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8767, log_level="warning")
