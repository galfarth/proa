"""Loopback-only UI integration harness, never a production authentication mode.

Inference uses the persisted real CONAB artifact. Only identity is a fixture.
Production authorization is covered separately in test_market_estimates.py.
"""

import os
from typing import Annotated
from uuid import uuid4

import uvicorn
from fastapi import FastAPI, Header, HTTPException

from app.api.routes import intelligence
from app.models.user_profile import ProfileType, UserProfile

TOKEN = os.environ["PROA_MARKET_TEST_TOKEN"]
app = FastAPI()


def fixture_profile(authorization: Annotated[str | None, Header()] = None):
    if authorization != "Bearer " + TOKEN:
        raise HTTPException(401)
    return UserProfile(
        auth_user_id=uuid4(),
        email="fixture@example.test",
        display_name="UI fixture",
        profile_type=ProfileType.SHIPPER,
        is_active=True,
    )


app.dependency_overrides[intelligence.Shipper.__metadata__[0].dependency] = (
    fixture_profile
)
app.include_router(intelligence.router, prefix="/api/v1")


@app.get("/health")
def health():
    return {
        "status": "TEST_HARNESS",
        "identity": "fixture",
        "model": "real local artifact",
    }


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8766, log_level="warning")
