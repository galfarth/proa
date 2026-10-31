import logging

from fastapi import APIRouter, HTTPException

from app.schemas.health import HealthResponse, ReadinessResponse
from app.services.readiness import check_readiness

router = APIRouter(tags=["health"])
logger = logging.getLogger(__name__)


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Process liveness only; does not check PostgreSQL or Supabase."""
    return HealthResponse()


@router.get("/ready", response_model=ReadinessResponse)
def ready() -> ReadinessResponse:
    """Dependency readiness; never discloses connection or artifact details."""
    try:
        check_readiness()
    except Exception as error:
        # Dependency errors can contain credentials; log only the exception type.
        logger.warning("Readiness unavailable: %s", type(error).__name__)
        raise HTTPException(503, "Serviço ainda não está pronto.") from None
    return ReadinessResponse()
