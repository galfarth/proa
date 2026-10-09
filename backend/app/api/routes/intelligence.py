from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies.auth import require_profile_types
from app.domain.antt.calculator import calculate, catalog
from app.domain.antt.schemas import FloorRequest, FloorResult
from app.ml.prediction.service import predict, status
from app.ml.schemas.dataset import FreightFeatures
from app.models.user_profile import ProfileType, UserProfile

router = APIRouter(prefix="/intelligence", tags=["intelligence"])
Shipper = Annotated[UserProfile, Depends(require_profile_types(ProfileType.SHIPPER))]


@router.get("/antt/coefficients")
def coefficients(profile: Shipper):
    return catalog()


@router.post("/antt/calculate", response_model=FloorResult)
def floor(request: FloorRequest, profile: Shipper):
    try:
        return calculate(request)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.get("/predictions/status")
def model_status(profile: Shipper):
    result = status()
    return {
        k: v for k, v in result.items() if k not in {"categories", "numeric_ranges"}
    }


@router.post("/predictions")
def prediction(request: FreightFeatures, profile: Shipper):
    result = predict(request)
    return {
        k: v for k, v in result.items() if k not in {"categories", "numeric_ranges"}
    }
