from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies.auth import require_profile_types
from app.api.routes.quotation import DB, no_cache
from app.domain.antt.schemas import FloorInput, FloorRequest, FloorResult
from app.ml.evaluation.experiment_summary import load_experiment_summary
from app.ml.prediction.service import predict, status
from app.ml.schemas.dataset import FreightFeatures
from app.models.user_profile import ProfileType, UserProfile
from app.services.antt import calculate_stored, catalog, history

router = APIRouter(
    prefix="/intelligence", tags=["intelligence"], dependencies=[Depends(no_cache)]
)
Shipper = Annotated[UserProfile, Depends(require_profile_types(ProfileType.SHIPPER))]


@router.get("/antt/coefficients")
def coefficients(profile: Shipper, db: DB, operation_date: date | None = None):
    return catalog(db, operation_date)


@router.post("/antt/calculate", response_model=FloorResult)
def floor(request: FloorInput, profile: Shipper, db: DB):
    try:
        return calculate_stored(
            db,
            profile,
            FloorRequest.model_validate(
                request.model_dump(exclude={"company_id", "branch_id", "route_id"})
            ),
            request.company_id,
            request.branch_id,
            request.route_id,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.get("/predictions/status")
def model_status(profile: Shipper):
    result = status()
    result["experimental_evaluation"] = load_experiment_summary()
    return {
        k: v for k, v in result.items() if k not in {"categories", "numeric_ranges"}
    }


@router.post("/predictions")
def prediction(request: FreightFeatures, profile: Shipper):
    result = predict(request)
    result["experimental_evaluation"] = load_experiment_summary()
    return {
        k: v for k, v in result.items() if k not in {"categories", "numeric_ranges"}
    }


@router.get("/antt/history")
def calculations(profile: Shipper, db: DB, company_id: UUID, branch_id: UUID):
    return history(db, profile, company_id, branch_id)
