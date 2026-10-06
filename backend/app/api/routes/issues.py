from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.routes.quotation import DB, Current, Shipper, no_cache
from app.schemas.issue import (
    IssueAction,
    IssueCreate,
    IssueFilters,
    IssueOutput,
    IssuePage,
)
from app.services import issues

router = APIRouter(tags=["issues"], dependencies=[Depends(no_cache)])


@router.get("/issues", response_model=IssuePage)
def listing(db: DB, profile: Current, filters: Annotated[IssueFilters, Query()]):
    return issues.listing(db, profile, filters)


@router.get("/issues/{identifier}", response_model=IssueOutput)
def detail(identifier: UUID, db: DB, profile: Current):
    return issues.view(db, issues.owned(db, profile, identifier), profile)


@router.post("/issues", response_model=IssueOutput)
def create(payload: IssueCreate, db: DB, profile: Shipper):
    return issues.view(db, issues.create(db, profile, payload), profile)


@router.post("/issues/{identifier}/actions", response_model=IssueOutput)
def action(identifier: UUID, payload: IssueAction, db: DB, profile: Current):
    return issues.view(db, issues.act(db, profile, identifier, payload), profile)
