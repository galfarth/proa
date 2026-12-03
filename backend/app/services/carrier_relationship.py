"""What a shipper branch has done with each carrier, read from its own records."""

from collections import defaultdict

from sqlalchemy import func, select

from app.models.contract import Contract
from app.models.cte import Cte
from app.models.invoice import Invoice
from app.models.quotation import Bid, Demand, Proposal
from app.repositories.quotation import demand_query
from app.services import contracts as contract_service
from app.services import invoices as invoice_service

EMPTY = {
    "proposals": 0,
    "selected_proposals": 0,
    "contracts": 0,
    "active_contracts": 0,
    "ctes": 0,
    "transported_volume": "0",
    "invoices": 0,
    "divergent_invoices": 0,
    "last_operation": None,
}


def relationships(db, profile, members, company_id, branch_id, carrier_ids):
    """Counts per carrier, limited to the active company/branch of the shipper."""
    ids = list(carrier_ids)
    result = defaultdict(lambda: dict(EMPTY))
    if not ids:
        return result
    visible_demands = (
        demand_query(members)
        .where(Demand.company_id == company_id, Demand.branch_id == branch_id)
        .with_only_columns(Demand.id)
    )
    for carrier, status, count, last in db.execute(
        select(
            Proposal.carrier_company_id,
            Proposal.status,
            func.count(),
            func.max(Proposal.created_at),
        )
        .join(Bid, Bid.id == Proposal.bid_id)
        .where(Bid.demand_id.in_(visible_demands))
        .where(Proposal.carrier_company_id.in_(ids))
        .group_by(Proposal.carrier_company_id, Proposal.status)
    ):
        row = result[carrier]
        row["proposals"] += count
        if status == "SELECTED":
            row["selected_proposals"] += count
        _touch(row, last)
    contracts = (
        contract_service.scoped_query(db, profile)
        .where(Contract.company_id == company_id, Contract.branch_id == branch_id)
        .where(Contract.carrier_company_id.in_(ids))
    )
    visible_contracts = contracts.with_only_columns(Contract.id)
    for carrier, status, count, last in db.execute(
        select(
            Contract.carrier_company_id,
            Contract.status,
            func.count(),
            func.max(Contract.created_at),
        )
        .where(Contract.id.in_(visible_contracts))
        .group_by(Contract.carrier_company_id, Contract.status)
    ):
        row = result[carrier]
        row["contracts"] += count
        if status == "ACTIVE":
            row["active_contracts"] += count
        _touch(row, last)
    for carrier, count, volume, last in db.execute(
        select(
            Cte.carrier_company_id,
            func.count(),
            func.coalesce(func.sum(Cte.volume), 0),
            func.max(Cte.issue_date),
        )
        .where(Cte.contract_id.in_(visible_contracts), Cte.status == "REGISTERED")
        .group_by(Cte.carrier_company_id)
    ):
        row = result[carrier]
        row["ctes"], row["transported_volume"] = count, str(volume)
        _touch(row, last)
    invoices = (
        invoice_service.scoped_query(db, profile)
        .where(Invoice.company_id == company_id, Invoice.branch_id == branch_id)
        .with_only_columns(Invoice.id)
    )
    for carrier, status, count in db.execute(
        select(Invoice.carrier_company_id, Invoice.status, func.count())
        .where(Invoice.id.in_(invoices), Invoice.carrier_company_id.in_(ids))
        .group_by(Invoice.carrier_company_id, Invoice.status)
    ):
        row = result[carrier]
        row["invoices"] += count
        if status == "DIVERGENT":
            row["divergent_invoices"] += count
    return result


def _touch(row, moment):
    if moment is None:
        return
    day = moment.date().isoformat() if hasattr(moment, "date") else str(moment)
    if row["last_operation"] is None or day > row["last_operation"]:
        row["last_operation"] = day


def with_history(db, profile, members, company_id, branch_id):
    """Carrier ids that sent a proposal to, or hold a contract with, the branch."""
    visible_demands = (
        demand_query(members)
        .where(Demand.company_id == company_id, Demand.branch_id == branch_id)
        .with_only_columns(Demand.id)
    )
    proposals = (
        select(Proposal.carrier_company_id)
        .join(Bid, Bid.id == Proposal.bid_id)
        .where(Bid.demand_id.in_(visible_demands))
    )
    contracts = (
        contract_service.scoped_query(db, profile)
        .where(Contract.company_id == company_id, Contract.branch_id == branch_id)
        .with_only_columns(Contract.carrier_company_id)
    )
    return proposals.union(contracts)
