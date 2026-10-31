"""Batch-load the authorized page without changing its public response contract."""

from collections import defaultdict

from sqlalchemy import func, select

from app.models.company import Branch, Company
from app.models.quotation import Bid, Demand, Proposal
from app.models.user_profile import UserProfile
from app.repositories.quotation import proposal_query
from app.services.master_data import DEMAND_REFERENCES
from app.services.quotation_views import demand_view, opportunity_view, proposal_view


def demand_page_views(db, demands):
    if not demands:
        return []
    demand_ids = {demand.id for demand in demands}
    bids_by_demand = defaultdict(list)
    for bid in db.scalars(
        select(Bid)
        .where(Bid.demand_id.in_(demand_ids))
        .order_by(Bid.round_number.desc())
    ):
        bids_by_demand[bid.demand_id].append(bid)
    proposal_counts = dict(
        db.execute(
            select(Bid.demand_id, func.count(Proposal.id))
            .join(Proposal, Proposal.bid_id == Bid.id)
            .where(Bid.demand_id.in_(demand_ids))
            .group_by(Bid.demand_id)
        ).all()
    )
    related = _operation_references(db, demands, [])
    related.extend(
        db.scalars(
            select(UserProfile).where(
                UserProfile.id.in_({d.created_by for d in demands})
            )
        )
    )
    items = [
        demand_view(
            db,
            demand,
            bids=bids_by_demand[demand.id],
            proposal_count=proposal_counts.get(demand.id, 0),
        )
        for demand in demands
    ]
    related.clear()
    return items


def opportunity_page_views(db, bids, members):
    if not bids:
        return []
    bid_ids = {bid.id for bid in bids}
    demands = db.scalars(
        select(Demand).where(Demand.id.in_({bid.demand_id for bid in bids}))
    ).all()
    own = db.scalars(proposal_query(members).where(Proposal.bid_id.in_(bid_ids))).all()
    own_by_bid = defaultdict(list)
    for proposal in own:
        own_by_bid[proposal.bid_id].append(proposal)

    ranked_ids = {
        bid.id for bid in bids if bid.quotation_mode == "RANKING" and own_by_bid[bid.id]
    }
    eligible_by_bid = defaultdict(list)
    if ranked_ids:
        # Competitors are used solely to compute the existing disclosed rank.
        # Only the scoped 'own' collection is passed to the proposal serializer.
        for proposal in db.scalars(
            select(Proposal).where(Proposal.bid_id.in_(ranked_ids))
        ):
            eligible_by_bid[proposal.bid_id].append(proposal)

    related = _operation_references(db, demands, own)

    items = [
        opportunity_view(
            db,
            bid,
            members,
            own=own_by_bid[bid.id],
            eligible=eligible_by_bid[bid.id],
        )
        for bid in bids
    ]
    related.clear()
    return items


def proposal_page_views(db, proposals):
    if not proposals:
        return []
    # The input rows were already restricted to the authorized carrier/branch.
    bids = db.scalars(
        select(Bid).where(Bid.id.in_({proposal.bid_id for proposal in proposals}))
    ).all()
    demands = db.scalars(
        select(Demand).where(Demand.id.in_({bid.demand_id for bid in bids}))
    ).all()
    related = _operation_references(db, demands, proposals)
    items = [proposal_view(db, proposal) for proposal in proposals]
    related.clear()
    return items


def _operation_references(db, demands, proposals):
    company_ids = {demand.company_id for demand in demands} | {
        proposal.carrier_company_id for proposal in proposals
    }
    branch_ids = {demand.branch_id for demand in demands}
    # SQLAlchemy's identity map uses weak references. Keep these objects alive
    # until serialization finishes so existing db.get calls remain memory-only.
    related = list(db.scalars(select(Company).where(Company.id.in_(company_ids))))
    related.extend(db.scalars(select(Branch).where(Branch.id.in_(branch_ids))))
    catalog_ids = defaultdict(set)
    for field, (model, _) in DEMAND_REFERENCES.items():
        catalog_ids[model].update(
            value for demand in demands if (value := getattr(demand, field))
        )
    for model, ids in catalog_ids.items():
        if ids:
            related.extend(db.scalars(select(model).where(model.id.in_(ids))))

    return related
