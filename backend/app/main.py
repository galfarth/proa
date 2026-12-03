from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.administration import router as administration_router
from app.api.routes.analytics import router as analytics_router
from app.api.routes.audits import router as audits_router
from app.api.routes.auth import router as auth_router
from app.api.routes.chat import router as chat_router
from app.api.routes.contracts import router as contracts_router
from app.api.routes.cte_imports import router as imports_router
from app.api.routes.ctes import router as ctes_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.fleet import router as fleet_router
from app.api.routes.health import router as health_router
from app.api.routes.integrations import router as integrations_router
from app.api.routes.intelligence import router as intelligence_router
from app.api.routes.invoices import router as invoices_router
from app.api.routes.issues import router as issues_router
from app.api.routes.master_data import router as master_data_router
from app.api.routes.notifications import router as notifications_router
from app.api.routes.operational_registry import router as operational_registry_router
from app.api.routes.prospecting import router as prospecting_router
from app.api.routes.quotation import router as quotation_router
from app.core.config import Settings, get_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings if settings is not None else get_settings()
    application = FastAPI(title=config.app_name)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_origins,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    application.include_router(analytics_router, prefix=config.api_v1_prefix)
    application.include_router(fleet_router, prefix=config.api_v1_prefix)
    application.include_router(dashboard_router, prefix=config.api_v1_prefix)
    application.include_router(notifications_router, prefix=config.api_v1_prefix)
    application.include_router(administration_router, prefix=config.api_v1_prefix)
    application.include_router(chat_router, prefix=config.api_v1_prefix)
    application.include_router(prospecting_router, prefix=config.api_v1_prefix)
    application.include_router(intelligence_router, prefix=config.api_v1_prefix)
    application.include_router(issues_router, prefix=config.api_v1_prefix)
    application.include_router(audits_router, prefix=config.api_v1_prefix)
    application.include_router(imports_router, prefix=config.api_v1_prefix)
    application.include_router(invoices_router, prefix=config.api_v1_prefix)
    application.include_router(ctes_router, prefix=config.api_v1_prefix)
    application.include_router(contracts_router, prefix=config.api_v1_prefix)
    application.include_router(health_router, prefix=config.api_v1_prefix)
    application.include_router(auth_router, prefix=config.api_v1_prefix)
    application.include_router(quotation_router, prefix=config.api_v1_prefix)
    application.include_router(master_data_router, prefix=config.api_v1_prefix)
    application.include_router(operational_registry_router, prefix=config.api_v1_prefix)
    application.include_router(integrations_router, prefix=config.api_v1_prefix)
    return application


app = create_app()
