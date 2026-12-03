from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_profile, require_profile_types
from app.db.session import get_db_session
from app.models.company import Branch, Company, CompanyMembership
from app.models.quotation import BidCarrier, Demand, Proposal
from app.models.user_profile import ProfileType, UserProfile
from app.repositories.quotation import memberships, opportunity_query
from app.schemas.quotation import (
    BidInput,
    DemandInput,
    DemandPatch,
    ListFilters,
    ProposalInput,
)
from app.schemas.quotation_output import (
    BidDetailOutput,
    BidOutput,
    DemandOutput,
    MembershipOutput,
    OpportunityOutput,
    OptionOutput,
    PageOutput,
    ProposalOutput,
)
from app.schemas.selection import (
    ComparisonOutput,
    ReverseInput,
    SelectInput,
    SelectionHistory,
    SelectionOutput,
)
from app.services import proposal_selection as decisions
from app.services import quotation as service
from app.services.master_data import scoped_members
from app.services.quotation_lists import listing
from app.services.quotation_views import (
    bid_view,
    demand_view,
    opportunity_view,
    proposal_view,
)


def no_cache(response: Response):
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(tags=["quotation"], dependencies=[Depends(no_cache)])
DB = Annotated[Session, Depends(get_db_session)]
Shipper = Annotated[UserProfile, Depends(require_profile_types(ProfileType.SHIPPER))]
Carrier = Annotated[UserProfile, Depends(require_profile_types(ProfileType.CARRIER))]
Current = Annotated[UserProfile, Depends(get_current_profile)]
Filters = Annotated[ListFilters, Query()]


@router.get("/me/memberships", response_model=list[MembershipOutput])
def my_memberships(db: DB, profile: Current):
    result = []
    for m in memberships(db, profile):
        company = db.get(Company, m.company_id)
        query = select(Branch).where(
            Branch.company_id == m.company_id, Branch.is_active.is_(True)
        )
        if m.branch_id:
            query = query.where(Branch.id == m.branch_id)
        result.append(
            {
                "id": m.id,
                "company_id": m.company_id,
                "company_name": company.trade_name,
                "company_type": company.company_type,
                "branch_id": m.branch_id,
                "branches": [{"id": b.id, "name": b.name} for b in db.scalars(query)],
            }
        )
    return result


@router.get("/quotation/carriers", response_model=list[OptionOutput])
def carrier_directory(db: DB, profile: Shipper):
    if not memberships(db, profile):
        raise HTTPException(403, "Usuário sem vínculo empresarial ativo.")
    # Minimal directory for explicit invitations, not a homologation/score module.
    return [
        {"id": c.id, "name": c.trade_name}
        for c in db.scalars(
            select(Company)
            .where(Company.company_type == "CARRIER", Company.is_active.is_(True))
            .order_by(Company.trade_name)
        )
    ]


@router.get("/quotation/responsibles", response_model=list[OptionOutput])
def responsible_directory(db: DB, profile: Shipper):
    members = memberships(db, profile)
    conditions = []

    for m in members:
        conditions.append(
            and_(
                CompanyMembership.company_id == m.company_id,
                True
                if m.branch_id is None
                else or_(
                    CompanyMembership.branch_id == m.branch_id,
                    CompanyMembership.branch_id.is_(None),
                ),
            )
        )
    rows = db.scalars(
        select(UserProfile)
        .join(CompanyMembership, CompanyMembership.user_profile_id == UserProfile.id)
        .where(
            UserProfile.is_active.is_(True),
            CompanyMembership.is_active.is_(True),
            or_(False, *conditions),
        )
        .distinct()
    ).all()
    return [{"id": p.id, "name": p.display_name} for p in rows]


@router.get("/demands", response_model=PageOutput[DemandOutput])
def demands(db: DB, profile: Shipper, filters: Filters):
    return listing(
        db,
        scoped_members(db, profile, filters.company_id, filters.branch_id),
        filters,
        "demands",
    )


@router.post("/demands", response_model=DemandOutput, status_code=201)
def create_demand(payload: DemandInput, db: DB, profile: Shipper):
    return demand_view(db, service.create_demand(db, profile, payload))


@router.get("/demands/{demand_id}", response_model=DemandOutput)
def get_demand(demand_id: UUID, db: DB, profile: Shipper):
    return demand_view(db, service.owned_demand(db, profile, demand_id))


@router.patch("/demands/{demand_id}", response_model=DemandOutput)
def patch_demand(demand_id: UUID, payload: DemandPatch, db: DB, profile: Shipper):
    return demand_view(db, service.patch_demand(db, profile, demand_id, payload))


@router.post("/demands/{demand_id}/bids", response_model=BidOutput, status_code=201)
def create_bid(demand_id: UUID, payload: BidInput, db: DB, profile: Shipper):
    return bid_view(service.create_bid(db, profile, demand_id, payload))


@router.get("/bids/{bid_id}", response_model=BidDetailOutput)
def get_bid(bid_id: UUID, db: DB, profile: Shipper):
    bid = service.owned_bid(db, profile, bid_id)
    return bid_view(bid) | {
        "carrier_company_ids": list(
            db.scalars(
                select(BidCarrier.carrier_company_id).where(BidCarrier.bid_id == bid.id)
            )
        )
    }


@router.post("/bids/{bid_id}/publish", response_model=BidOutput)
def publish(bid_id: UUID, db: DB, profile: Shipper):
    return bid_view(service.publish_bid(db, profile, bid_id))


@router.get("/bids/{bid_id}/proposals", response_model=list[ProposalOutput])
def proposals(bid_id: UUID, db: DB, profile: Shipper):
    service.owned_bid(db, profile, bid_id)
    return [
        proposal_view(db, p)
        for p in db.scalars(
            select(Proposal)
            .where(Proposal.bid_id == bid_id)
            .order_by(Proposal.created_at)
        )
    ]


@router.get("/opportunities", response_model=PageOutput[OpportunityOutput])
def opportunities(db: DB, profile: Carrier, filters: Filters):
    return listing(
        db,
        scoped_members(db, profile, filters.company_id, filters.branch_id),
        filters,
        "opportunities",
    )


@router.get("/opportunities/{bid_id}", response_model=OpportunityOutput)
def get_opportunity(bid_id: UUID, db: DB, profile: Carrier):
    return opportunity_view(
        db, service.opportunity(db, profile, bid_id), memberships(db, profile)
    )


@router.post(
    "/opportunities/{bid_id}/proposals", response_model=ProposalOutput, status_code=201
)
def submit(bid_id: UUID, payload: ProposalInput, db: DB, profile: Carrier):
    return proposal_view(db, service.submit_proposal(db, profile, bid_id, payload))


@router.get("/me/proposals", response_model=PageOutput[ProposalOutput])
def my_proposals(db: DB, profile: Carrier, filters: Filters):
    return listing(
        db,
        scoped_members(db, profile, filters.company_id, filters.branch_id),
        filters,
        "proposals",
    )


@router.get("/quotation/shippers", response_model=list[OptionOutput])
def accessible_shippers(db: DB, profile: Carrier):
    query = opportunity_query(memberships(db, profile))
    rows = db.execute(
        query.with_only_columns(Company.id, Company.trade_name)
        .distinct()
        .order_by(Company.trade_name)
    ).all()
    return [{"id": row.id, "name": row.trade_name} for row in rows]


@router.patch("/bids/{bid_id}", response_model=BidOutput)
def update_bid(bid_id: UUID, payload: BidInput, db: DB, profile: Shipper):
    return bid_view(service.update_bid(db, profile, bid_id, payload))


@router.get("/bids/{bid_id}/comparison", response_model=ComparisonOutput)
def compare_proposals(bid_id: UUID, db: DB, profile: Shipper):
    return decisions.comparison(db, profile, bid_id)


@router.get("/bids/{bid_id}/selection", response_model=SelectionHistory)
def get_selection(bid_id: UUID, db: DB, profile: Shipper):
    return decisions.selection_history(db, profile, bid_id)


@router.post(
    "/proposals/{proposal_id}/select", response_model=SelectionOutput, status_code=201
)
def select_proposal(proposal_id: UUID, payload: SelectInput, db: DB, profile: Shipper):
    return decisions.select_proposal(db, profile, proposal_id, payload)


@router.post("/bids/{bid_id}/selection/reverse", response_model=SelectionOutput)
def reverse_selection(bid_id: UUID, payload: ReverseInput, db: DB, profile: Shipper):
    return decisions.reverse_selection(db, profile, bid_id, payload)


@router.get("/opportunities/{bid_id}/antt-reference")
def opportunity_antt_reference(
    bid_id: UUID,
    db: DB,
    profile: Carrier,
    vehicle_type_id: UUID | None = None,
    capacity_t: Annotated[Decimal | None, Query(gt=0, le=1000)] = None,
    distance_km: Annotated[Decimal | None, Query(gt=0, le=100000)] = None,
    cargo_type: Annotated[str, Query(max_length=100)] = "",
):
    from app.services.antt import opportunity_reference

    demand = db.get(Demand, service.opportunity(db, profile, bid_id).demand_id)
    return opportunity_reference(
        db, demand, vehicle_type_id, capacity_t, distance_km, cargo_type
    )


@router.post("/opportunities/{bid_id}/compatibility")
def evaluate_compatibility(
    bid_id: UUID, payload: ProposalInput, db: DB, profile: Carrier
):
    from app.services.fleet_compatibility import assess

    return assess(db, profile, bid_id, payload)
