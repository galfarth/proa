from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.company import Branch, Company
from app.models.master_data import Location
from app.models.quotation import Bid, Demand, Proposal
from app.models.user_profile import UserProfile
from app.repositories.quotation import proposal_query
from app.services.master_data import DEMAND_REFERENCES
from app.services.quotation import utc


def fields(row, names):
    result = {}
    for name in names.split():
        value = getattr(row, name)
        result[name] = str(value) if isinstance(value, Decimal) else value
    return result


def code(prefix, row):
    return row.code


def bid_view(bid):
    data = fields(
        bid,
        "id demand_id round_number status quotation_mode pricing_basis "
        "procurement_type "
        "publication_date deadline notes "
        "created_at updated_at",
    )
    if bid.status == "OPEN" and utc(bid.deadline) <= datetime.now(UTC):
        data["status"] = "UNDER_REVIEW"
    return data | {"code": code("BID", bid)}


def place_view(location: Location):
    """Where to load or unload; the contacts of the place stay private."""
    street = ", ".join(filter(None, [location.street, location.number]))
    parts = [street, location.complement, location.district]
    if location.postal_code:
        parts.append(f"CEP {location.postal_code}")
    return {
        "city": "/".join(filter(None, [location.city, location.state])),
        "address": " • ".join(filter(None, parts)),
    }


def demand_view(
    db: Session, row: Demand, private=True, *, bids=None, proposal_count=None
):
    data = fields(
        row,
        "id company_id branch_id origin destination product packaging "
        "volume unit package_quantity loading_date loading_end_date "
        "delivery_information "
        "vehicle_requirements required_implement_id minimum_vehicle_capacity_t "
        "maximum_axle_count distance_km quotation_model minimum_validity_days "
        "payment_terms adjustment created_at updated_at",
    )
    data["catalog_references"] = {}
    for field, (model, _) in DEMAND_REFERENCES.items():
        record_id = getattr(row, field)
        data[field] = record_id
        record = db.get(model, record_id) if record_id else None
        if record:
            data["catalog_references"][field] = {
                "id": str(record.id),
                "code": record.code,
                "name": record.name,
                "is_active": record.is_active,
            }
            if isinstance(record, Location):
                data["catalog_references"][field] |= place_view(record)
    company, branch = db.get(Company, row.company_id), db.get(Branch, row.branch_id)
    data.update(
        code=code("DEM", row), company_name=company.trade_name, branch_name=branch.name
    )
    if private:
        data.update(
            fields(row, "created_by operational_notes commercial_notes target_value")
        )
        owner = db.get(UserProfile, row.created_by)
        if bids is None:
            bids = db.scalars(
                select(Bid)
                .where(Bid.demand_id == row.id)
                .order_by(Bid.round_number.desc())
            ).all()
        data["bids"] = [bid_view(b) for b in bids]
        data["created_by_name"] = owner.display_name
        data["status"] = (
            "DRAFT"
            if row.status == "DRAFT"
            else (
                "QUOTATION"
                if any(bid_view(b)["status"] == "OPEN" for b in bids)
                else "DECISION"
            )
        )
        data["proposal_count"] = (
            proposal_count
            if proposal_count is not None
            else db.scalar(
                select(func.count())
                .select_from(Proposal)
                .join(Bid, Bid.id == Proposal.bid_id)
                .where(Bid.demand_id == row.id)
            )
        )
    return data


def proposal_view(db: Session, row: Proposal):
    data = fields(
        row,
        "id bid_id carrier_company_id carrier_branch_id freight_value "
        "price_per_ton available_capacity vehicle_type vehicle_type_id validity_date "
        "loading_availability notes status created_at updated_at "
        "fleet_capability_id compatibility_snapshot",
    )
    bid = db.get(Bid, row.bid_id)
    data.update(
        code=code("PROP", row),
        carrier_name=db.get(Company, row.carrier_company_id).trade_name,
        status=effective_proposal_status(row),
        bid_code=code("BID", bid),
        demand=demand_view(db, db.get(Demand, bid.demand_id), private=False),
    )
    return data


def opportunity_view(db: Session, bid: Bid, members, *, own=None, eligible=None):
    if own is None:
        own = db.scalars(proposal_query(members).where(Proposal.bid_id == bid.id)).all()
    demand = db.get(Demand, bid.demand_id)
    rank = None
    if bid.quotation_mode == "RANKING" and own:
        if eligible is None:
            eligible = db.scalars(
                select(Proposal).where(Proposal.bid_id == bid.id)
            ).all()
        own_value = min(p.freight_value for p in own)
        rank = 1 + sum(
            p.freight_value < own_value
            for p in eligible
            if effective_proposal_status(p) not in {"EXPIRED", "WITHDRAWN"}
        )
    return bid_view(bid) | {
        "disclosed_target": str(demand.target_value)
        if bid.quotation_mode == "TARGET" and demand.target_value is not None
        else None,
        "own_price_rank": rank,
        "demand": demand_view(db, db.get(Demand, bid.demand_id), private=False),
        "my_proposals": [proposal_view(db, p) for p in own],
    }


def effective_proposal_status(row, today=None):
    today = today or datetime.now(UTC).date()
    if row.status in {"SUBMITTED", "NOT_SELECTED"} and row.validity_date < today:
        return "EXPIRED"
    return row.status
