from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Query

from app.api.dependencies.auth import require_profile_types
from app.api.routes.quotation import DB, no_cache
from app.domain.antt.schemas import (
    CommercialInput,
    DemandFloorReference,
    FloorCategoryCurve,
    FloorDistanceCurve,
    FloorInput,
    FloorRequest,
    FloorResult,
)
from app.domain.antt.validity import CalculationPurpose
from app.ml.evaluation.experiment_registry import list_experiments
from app.ml.evaluation.experiment_summary import load_experiment_summary
from app.ml.evaluation.interactive_backtest import catalog as experiment_catalog
from app.ml.evaluation.interactive_backtest import run_backtest, source_status
from app.ml.market import history as market_history
from app.ml.market.schemas import (
    HistoryRoutes,
    MarketCatalog,
    MarketEstimate,
    MarketOverview,
    MarketRequest,
    RouteHistory,
)
from app.ml.market.service import catalog as market_catalog
from app.ml.market.service import estimate as market_estimate
from app.ml.market.service import overview as market_overview
from app.ml.prediction.service import predict, status
from app.ml.schemas.dataset import FreightFeatures
from app.models.user_profile import ProfileType, UserProfile
from app.services.antt import (
    calculate_stored,
    catalog,
    category_curve,
    commercial,
    demand_reference,
    distance_curve,
    history,
    version_history,
)
from app.services.vehicle_capacity import require_plausible_capacity

router = APIRouter(
    prefix="/intelligence", tags=["intelligence"], dependencies=[Depends(no_cache)]
)
Shipper = Annotated[UserProfile, Depends(require_profile_types(ProfileType.SHIPPER))]


@router.get("/market-estimates/catalog", response_model=MarketCatalog)
def monthly_survey_catalog(profile: Shipper):
    return market_catalog()


@router.get("/market-estimates/overview", response_model=MarketOverview)
def monthly_survey_overview(profile: Shipper):
    return market_overview()


@router.post("/market-estimates", response_model=MarketEstimate)
def monthly_survey_estimate(request: MarketRequest, profile: Shipper):
    return market_estimate(request)


@router.get("/market-estimates/history", response_model=HistoryRoutes)
def monthly_survey_history_routes(profile: Shipper):
    try:
        return market_history.routes()
    except (OSError, ValueError, KeyError):
        return HistoryRoutes(
            status="UNAVAILABLE",
            message="A base histórica do modelo não está disponível no servidor.",
        )


@router.get("/market-estimates/history/{route_id}", response_model=RouteHistory)
def monthly_survey_route_history(
    route_id: Annotated[str, Path(pattern=r"^\d{7}>\d{7}$")], profile: Shipper
):
    try:
        result = market_history.route_history(route_id)
    except (OSError, ValueError, KeyError) as exc:
        raise HTTPException(
            503, "A base histórica do modelo não está disponível."
        ) from exc
    if result is None:
        raise HTTPException(404, "Rota sem histórico na pesquisa CONAB.")
    return result


@router.post("/antt/commercial")
def commercial_quote(request: CommercialInput, profile: Shipper, db: DB):
    try:
        return commercial(db, profile, request)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.get("/antt/coefficients")
def coefficients(
    profile: Shipper,
    db: DB,
    operation_date: date | None = None,
    purpose: CalculationPurpose = "CONFIRMED_DATE",
):
    return catalog(db, operation_date, purpose)


@router.get("/antt/versions")
def antt_versions(profile: Shipper, db: DB):
    return version_history(db)


@router.post("/antt/distance-curve")
def antt_distance_curve(request: FloorDistanceCurve, profile: Shipper, db: DB):
    try:
        return distance_curve(db, request)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.post("/antt/category-curve")
def antt_category_curve(request: FloorCategoryCurve, profile: Shipper, db: DB):
    try:
        return category_curve(db, request)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.post("/antt/demand-reference")
def antt_demand_reference(request: DemandFloorReference, profile: Shipper, db: DB):
    require_plausible_capacity(
        db, request.vehicle_type_id, request.minimum_capacity_t, "minimum_capacity_t"
    )
    try:
        return demand_reference(db, request)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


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


@router.get("/experiments/source-status")
def experiment_source_status(profile: Shipper):
    return source_status()


@router.get("/experiments/history")
def experiment_history(profile: Shipper):
    return list_experiments()


@router.get("/experiments/catalog")
def experiment_options(profile: Shipper):
    try:
        return experiment_catalog()
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(
            503,
            "A base experimental revisada não está disponível no servidor.",
        ) from exc


@router.get("/experiments/backtest")
def experiment_backtest(
    profile: Shipper,
    date_from: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}$")] = None,
    date_to: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}$")] = None,
    origin_city: str | None = None,
    origin_state: str | None = None,
    destination_city: str | None = None,
    destination_state: str | None = None,
    distance_min: float | None = Query(default=None, gt=0),
    distance_max: float | None = Query(default=None, gt=0),
):
    try:
        for value in (date_from, date_to):
            if value:
                datetime.strptime(value, "%Y-%m")
        if date_from and date_to and date_from > date_to:
            raise HTTPException(422, "O início do período deve anteceder o fim.")
        if distance_min and distance_max and distance_min > distance_max:
            raise HTTPException(422, "A distância mínima deve ser menor que a máxima.")
        return run_backtest(
            date_from=date_from,
            date_to=date_to,
            origin_city=origin_city,
            origin_state=origin_state,
            destination_city=destination_city,
            destination_state=destination_state,
            distance_min=distance_min,
            distance_max=distance_max,
        )
    except ValueError as exc:
        raise HTTPException(422, "Período inválido para análise histórica.") from exc
    except (FileNotFoundError, OSError) as exc:
        raise HTTPException(
            503,
            "A base experimental revisada não está disponível no servidor.",
        ) from exc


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
