from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response

from app.api.routes.quotation import DB, Current, no_cache
from app.schemas.analytics import AnalyticsFilters
from app.services.analytics import analytics
from app.services.analytics_export import export

router = APIRouter(tags=["analytics"], dependencies=[Depends(no_cache)])
Filters = Annotated[AnalyticsFilters, Query()]


@router.get("/dashboard/analytics")
def report(db: DB, profile: Current, filters: Filters):
    return analytics(db, profile, filters)


@router.get("/dashboard/analytics/export/{format}")
def download(
    format: Literal["csv", "xlsx"], db: DB, profile: Current, filters: Filters
):
    content, mime = export(analytics(db, profile, filters), format)
    return Response(
        content,
        media_type=mime,
        headers={
            "Content-Disposition": f'attachment; filename="proa-analytics.{format}"',
            "Cache-Control": "no-store",
        },
    )
