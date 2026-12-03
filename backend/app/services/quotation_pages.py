"""Batch-load the authorized page without changing its public response contract."""

from collections import defaultdict

from sqlalchemy import func, select
from sqlalchemy.orm import aliased, lazyload

from app.models.company import Branch, Company
from app.models.master_data import Product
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
    proposal_counts = defaultdict(int)
    proposals = (
        select(func.count(Proposal.id))
        .where(Proposal.bid_id == Bid.id)
        .scalar_subquery()
    )
    for bid, count in db.execute(
        select(Bid, proposals)
        .where(Bid.demand_id.in_(demand_ids))
        .order_by(Bid.round_number.desc())
    ):
        bids_by_demand[bid.demand_id].append(bid)
        proposal_counts[bid.demand_id] += count
    related = _with_references(db, Demand.id.in_(demand_ids), owner=True)
    items = [
        demand_view(
            db,
            demand,
            bids=bids_by_demand[demand.id],
            proposal_count=proposal_counts[demand.id],
        )
        for demand in demands
    ]
    related.clear()
    return items


def opportunity_page_views(db, bids, members):
    if not bids:
        return []
    bid_ids = {bid.id for bid in bids}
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

    related = _with_references(
        db,
        Demand.id.in_({bid.demand_id for bid in bids}),
        carriers={proposal.carrier_company_id for proposal in own},
    )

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
    related = _with_references(
        db,
        Bid.id.in_({proposal.bid_id for proposal in proposals}),
        carriers={proposal.carrier_company_id for proposal in proposals},
        bids=True,
    )
    items = [proposal_view(db, proposal) for proposal in proposals]
    related.clear()
    return items


def _with_references(db, condition, *, owner=False, carriers=(), bids=False):
    """Demands and everything their rows name, read in a single round trip.

    The database is far from the API, so one wide statement is much faster than
    one small statement per catalog. SQLAlchemy's identity map uses weak
    references: keep the returned objects alive until serialization finishes so
    the serializers' ``db.get`` calls stay memory-only.
    """
    query = (
        select(Demand, Company, Branch)
        .join(Company, Company.id == Demand.company_id)
        .join(Branch, Branch.id == Demand.branch_id)
    )
    if bids:
        query = query.add_columns(Bid).join(Bid, Bid.demand_id == Demand.id)
    if owner:
        query = query.add_columns(UserProfile).join(
            UserProfile, UserProfile.id == Demand.created_by
        )
    if carriers:
        # The carrier sees only its own proposals: normally a single company.
        carrier = aliased(Company)
        query = query.add_columns(carrier).join(carrier, carrier.id.in_(carriers))
    for field, (model, _) in DEMAND_REFERENCES.items():
        record = aliased(model)
        query = query.add_columns(record).outerjoin(
            record, record.id == getattr(Demand, field)
        )
        if model is Product:
            query = query.options(lazyload(record.packaging_links))
    return [item for row in db.execute(query.where(condition)) for item in row]
