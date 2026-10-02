from datetime import UTC, datetime

from sqlalchemy import and_, case, exists, or_, select
from sqlalchemy.orm import Session

from app.models.company import Branch, Company, CompanyMembership
from app.models.quotation import Bid, BidCarrier, Demand, Proposal
from app.models.user_profile import UserProfile


def memberships(db: Session, profile: UserProfile):
    return db.scalars(
        select(CompanyMembership)
        .join(Company, Company.id == CompanyMembership.company_id)
        .outerjoin(Branch, Branch.id == CompanyMembership.branch_id)
        .where(
            CompanyMembership.user_profile_id == profile.id,
            CompanyMembership.is_active.is_(True),
            Company.is_active.is_(True),
            Company.company_type == profile.profile_type.value,
            or_(CompanyMembership.branch_id.is_(None), Branch.is_active.is_(True)),
        )
    ).all()


def tenant_condition(members, company_column, branch_column):
    return or_(
        False,
        *[
            and_(
                company_column == m.company_id,
                True if m.branch_id is None else branch_column == m.branch_id,
            )
            for m in members
        ],
    )


def demand_query(members):
    return (
        select(Demand)
        .join(Branch, Branch.id == Demand.branch_id)
        .where(
            Branch.is_active.is_(True),
            tenant_condition(members, Demand.company_id, Demand.branch_id),
        )
    )


def opportunity_query(members):
    return (
        select(Bid)
        .join(Demand, Demand.id == Bid.demand_id)
        .join(Company, Company.id == Demand.company_id)
        .join(Branch, Branch.id == Demand.branch_id)
        .where(
            Bid.status != "DRAFT",
            Company.is_active.is_(True),
            Branch.is_active.is_(True),
            exists(
                select(BidCarrier.id).where(
                    BidCarrier.bid_id == Bid.id,
                    BidCarrier.carrier_company_id.in_([m.company_id for m in members]),
                )
            ),
        )
    )


def proposal_query(members):
    return (
        select(Proposal)
        .join(Bid, Bid.id == Proposal.bid_id)
        .join(Demand, Demand.id == Bid.demand_id)
        .join(Branch, Branch.id == Proposal.carrier_branch_id)
        .where(
            Branch.is_active.is_(True),
            tenant_condition(
                members, Proposal.carrier_company_id, Proposal.carrier_branch_id
            ),
        )
    )


def bid_status():
    return case(
        (and_(Bid.status == "OPEN", Bid.deadline <= datetime.now(UTC)), "UNDER_REVIEW"),
        else_=Bid.status,
    )


def demand_status():
    open_bid = exists(
        select(Bid.id).where(
            Bid.demand_id == Demand.id,
            Bid.status == "OPEN",
            Bid.deadline > datetime.now(UTC),
        )
    )
    return case(
        (Demand.status == "DRAFT", "DRAFT"), (open_bid, "QUOTATION"), else_="DECISION"
    )


def proposal_status():
    return case(
        (
            and_(
                Proposal.status.in_(["SUBMITTED", "NOT_SELECTED"]),
                Proposal.validity_date < datetime.now(UTC).date(),
            ),
            "EXPIRED",
        ),
        else_=Proposal.status,
    )
