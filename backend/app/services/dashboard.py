"""Tenant-scoped operational aggregates shared by dashboard and assistant."""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit import Audit
from app.models.contract import Contract
from app.models.cte import Cte
from app.models.invoice import Invoice
from app.models.issue import Issue
from app.models.quotation import Bid, Demand, Proposal
from app.models.user_profile import ProfileType
from app.repositories.quotation import (
    bid_status,
    demand_query,
    demand_status,
    opportunity_query,
    proposal_query,
)
from app.services import contracts, ctes, invoices, issues
from app.services.master_data import scoped_members


def operational_summary(
    db: Session,
    profile,
    company_id: UUID,
    branch_id: UUID,
) -> dict[str, int | str]:
    members = scoped_members(db, profile, company_id, branch_id)
    carrier = profile.profile_type == ProfileType.CARRIER

    # Every figure is a scalar subquery of ONE statement: the API and the
    # database are far apart, so each extra statement costs a network round trip.
    def count(query):
        return select(func.count()).select_from(query.subquery()).scalar_subquery()

    company_col = Contract.carrier_company_id if carrier else Contract.company_id
    branch_col = Contract.carrier_branch_id if carrier else Contract.branch_id
    contract_query = contracts.scoped_query(db, profile).where(
        company_col == company_id, branch_col == branch_id
    )
    contract_ids = contract_query.with_only_columns(Contract.id)
    invoice_query = invoices.scoped_query(db, profile).where(
        (Invoice.carrier_company_id if carrier else Invoice.company_id) == company_id,
        (Invoice.carrier_branch_id if carrier else Invoice.branch_id) == branch_id,
    )
    invoice_ids = invoice_query.with_only_columns(Invoice.id)
    issue_query = issues.scoped(db, profile).where(Audit.invoice_id.in_(invoice_ids))
    cte_query = ctes.scoped_query(db, profile).where(Cte.contract_id.in_(contract_ids))
    divergent = invoice_query.where(Invoice.status == "DIVERGENT")
    totals = divergent.with_only_columns(Invoice.total_value).subquery()
    figures = {
        "active_contracts": count(
            contract_query.where(contracts.contract_status() == "ACTIVE")
        ),
        "ctes": count(cte_query),
        "divergent_ctes": count(cte_query.where(Cte.has_divergence.is_(True))),
        "invoices_pending_audit": count(
            invoice_query.where(Invoice.status.in_(["SUBMITTED", "UNDER_AUDIT"]))
        ),
        "divergent_invoices": count(divergent),
        "value_in_divergent_invoices": select(
            func.coalesce(func.sum(totals.c.total_value), 0)
        ).scalar_subquery(),
        "open_issues": count(
            issue_query.where(Issue.status.in_(["OPEN", "IN_PROGRESS"]))
        ),
        "critical_issues": count(
            issue_query.where(
                Issue.status.in_(["OPEN", "IN_PROGRESS"]),
                Issue.severity == "CRITICAL",
            )
        ),
    }
    if carrier:
        proposals = proposal_query(members).where(
            Proposal.carrier_company_id == company_id,
            Proposal.carrier_branch_id == branch_id,
        )
        figures.update(
            opportunities=count(
                opportunity_query(members).where(bid_status() == "OPEN")
            ),
            proposals=count(proposals),
            selected_proposals=count(proposals.where(Proposal.status == "SELECTED")),
            sent_invoices=count(
                invoice_query.where(
                    Invoice.submitted_at.is_not(None), Invoice.status != "CANCELLED"
                )
            ),
        )
    else:
        demands = demand_query(members).where(
            Demand.company_id == company_id, Demand.branch_id == branch_id
        )
        demand_ids = demands.with_only_columns(Demand.id)
        bids = select(Bid).where(Bid.demand_id.in_(demand_ids))
        figures.update(
            open_demands=count(
                demands.where(demand_status().in_(["DRAFT", "QUOTATION"]))
            ),
            active_bids=count(bids.where(bid_status() == "OPEN")),
            received_proposals=count(
                select(Proposal).where(Proposal.bid_id.in_(bids.with_only_columns(Bid.id)))
            ),
        )
    row = db.execute(
        select(*(value.label(name) for name, value in figures.items()))
    ).one()
    result: dict[str, int | str] = dict(row._mapping)
    result["value_in_divergent_invoices"] = str(result["value_in_divergent_invoices"])
    return result
