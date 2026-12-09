import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class MarketRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    route_id: str = Field(pattern=r"^\d{7}>\d{7}$")
    target_month: str = Field(pattern=r"^\d{4}-\d{2}$")

    @field_validator("target_month")
    @classmethod
    def calendar_month(cls, value: str) -> str:
        if not re.fullmatch(r"20\d{2}-(?:0[1-9]|1[0-2])", value):
            raise ValueError("Informe uma competência mensal válida.")
        return value


class Metrics(BaseModel):
    MAE: float
    RMSE: float
    MAPE: float
    R2: float | None
    rows: int


class Route(BaseModel):
    route_id: str
    origin_id: str
    origin_city: str
    origin_state: str
    destination_id: str
    destination_city: str
    destination_state: str
    reference_month: str
    target_month: str
    reference_available_at: str
    last_price_brl_t: float
    reported_distance_km: float
    observations: int
    lagged_samples: int
    source_url: str
    source_page: int
    test_metrics: Metrics


class ModelMetrics(BaseModel):
    validation: Metrics
    test: Metrics


class MarketCatalog(BaseModel):
    status: Literal["READY", "UNAVAILABLE"]
    message: str
    model_version: str | None = None
    dataset_version: str | None = None
    source: str | None = None
    unit: str = "R$/t"
    observation_unit: Literal["MONTHLY_ROUTE_PRICE_SURVEY"] = (
        "MONTHLY_ROUTE_PRICE_SURVEY"
    )
    selected_model: str | None = None
    reference_month: str | None = None
    target_month: str | None = None
    records: int = 0
    # How many surveyed prices became "previous month -> next month" training
    # pairs, and the evaluation split; older model cards may lack them.
    supervised_samples: int | None = None
    train_rows: int | None = None
    test_months: list[str] = []
    historical_routes: int = 0
    months: list[str] = []
    routes: list[Route] = []
    models: dict[str, ModelMetrics] = {}
    limitations: list[str] = []
    refit_description: str | None = None


class RouteEstimate(BaseModel):
    route: Route
    price_brl_t: float


class MarketOverview(MarketCatalog):
    """Catalog plus the next-month estimate of every covered route."""

    estimates: list[RouteEstimate] = []


class MarketEstimate(BaseModel):
    status: Literal["ESTIMATED", "OUT_OF_COVERAGE", "UNAVAILABLE"]
    message: str
    price_brl_t: float | None = None
    model_version: str | None = None
    dataset_version: str | None = None
    selected_model: str | None = None
    source: str | None = None
    unit: str = "R$/t"
    observation_unit: Literal["MONTHLY_ROUTE_PRICE_SURVEY"] = (
        "MONTHLY_ROUTE_PRICE_SURVEY"
    )
    route: Route | None = None
    test_metrics: Metrics | None = None
    limitations: list[str] = []


class HistoryRouteOption(BaseModel):
    route_id: str
    origin_city: str
    origin_state: str
    destination_city: str
    destination_state: str
    observations: int
    first_month: str
    last_month: str
    last_price_brl_t: float
    covered: bool
    backtested: bool


class HistoryRoutes(BaseModel):
    status: Literal["READY", "UNAVAILABLE"]
    message: str = ""
    model_version: str | None = None
    reference_month: str | None = None
    test_months: list[str] = Field(default_factory=list)
    routes: list[HistoryRouteOption] = Field(default_factory=list)


class HistoryPoint(BaseModel):
    month: str
    price_brl_t: float
    source_url: str
    source_page: int


class HistoryStats(BaseModel):
    last_month: str
    last_price_brl_t: float
    change_1m_pct: float | None
    change_12m_pct: float | None
    min_brl_t: float
    max_brl_t: float
    mean_last_12_brl_t: float


class BacktestMonth(BaseModel):
    month: str
    actual: float
    predictions: dict[str, float]


class RouteMetrics(BaseModel):
    MAE: float
    MAPE: float
    rows: int


class HistoryRoute(BaseModel):
    route_id: str
    origin_city: str
    origin_state: str
    destination_city: str
    destination_state: str
    reported_distance_km: float


class RouteHistory(BaseModel):
    status: Literal["READY"]
    route: HistoryRoute
    series: list[HistoryPoint]
    stats: HistoryStats
    covered: bool
    selected_model: str
    reference_month: str
    target_month: str
    test_months: list[str]
    backtest: list[BacktestMonth]
    route_metrics: dict[str, RouteMetrics]
    overall_test: dict[str, Metrics]
