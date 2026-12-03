"""Recent events each profile should know about, read from the business records.

Nothing is stored: every notification is the record that caused it (a proposal,
a decision, an invoice, an audit...), limited to the active company and branch.
All sources are read in one statement because the database is far from the API.
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy import Numeric, String, case, cast, literal, null, select, union_all

from app.models.audit import Audit
from app.models.contract import Contract
from app.models.invoice import Invoice
from app.models.invoice_correction import InvoiceCorrection
from app.models.issue import Issue
from app.models.quotation import Bid, BidCarrier, Demand, Proposal
from app.services import invoices, issues
from app.services.master_data import scoped_members
from app.services.sorting import company_name

WINDOW = timedelta(days=30)
LIMIT = 50


def _event(kind, target, code, party, amount, detail, moment):
    return select(
        literal(kind, String).label("kind"),
        target.label("target_id"),
        code.label("code"),
        cast(party, String).label("party"),
        cast(amount, Numeric(14, 2)).label("amount"),
        cast(detail, String).label("detail"),
        moment.label("created_at"),
    )


ROUTE = Demand.origin + " → " + Demand.destination


def _shipper_events(db, profile, company_id, branch_id, now):
    own_demand = (Demand.company_id == company_id, Demand.branch_id == branch_id)
    visible = (
        invoices.scoped_query(db, profile)
        .where(Invoice.company_id == company_id, Invoice.branch_id == branch_id)
        .with_only_columns(Invoice.id)
    )
    carrier = company_name(Invoice.carrier_company_id)
    return [
        _event(
            "PROPOSAL_RECEIVED",
            Demand.id,
            Proposal.code,
            company_name(Proposal.carrier_company_id),
            Proposal.freight_value,
            ROUTE,
            Proposal.created_at,
        )
        .select_from(Proposal)
        .join(Bid, Bid.id == Proposal.bid_id)
        .join(Demand, Demand.id == Bid.demand_id)
        .where(*own_demand),
        _event("BID_CLOSED", Demand.id, Bid.code, null(), null(), ROUTE, Bid.deadline)
        .select_from(Bid)
        .join(Demand, Demand.id == Bid.demand_id)
        .where(
            *own_demand, Bid.status.in_(["OPEN", "UNDER_REVIEW"]), Bid.deadline <= now
        ),
        _event(
            "INVOICE_RECEIVED",
            Invoice.id,
            Invoice.invoice_number,
            carrier,
            Invoice.total_value,
            null(),
            Invoice.submitted_at,
        ).where(Invoice.id.in_(visible)),
        _event(
            "AUDIT_DIVERGENT",
            Audit.id,
            Invoice.invoice_number,
            carrier,
            Audit.difference,
            null(),
            Audit.created_at,
        )
        .select_from(Audit)
        .join(Invoice, Invoice.id == Audit.invoice_id)
        .where(Invoice.id.in_(visible), Audit.status == "DIVERGENT"),
        _event(
            "ISSUE_RESOLVED",
            Issue.id,
            Issue.code,
            null(),
            null(),
            Issue.resolution,
            Issue.resolved_at,
        ).where(
            Issue.id.in_(_issues(db, profile, visible)),
            Issue.status == "RESOLVED",
            Issue.responsible_party == "CARRIER",
        ),
    ]


def _carrier_events(db, profile, company_id, branch_id, now):
    own_proposal = (
        Proposal.carrier_company_id == company_id,
        Proposal.carrier_branch_id == branch_id,
    )
    visible = (
        invoices.scoped_query(db, profile)
        .where(
            Invoice.carrier_company_id == company_id,
            Invoice.carrier_branch_id == branch_id,
        )
        .with_only_columns(Invoice.id)
    )
    shipper = company_name(Invoice.company_id)
    invoice_fields = (Invoice.id, Invoice.invoice_number, shipper, Invoice.total_value)
    return [
        _event(
            "OPPORTUNITY",
            Bid.id,
            Bid.code,
            company_name(Demand.company_id),
            null(),
            ROUTE,
            # A carrier may be invited after the Bid was published.
            case(
                (BidCarrier.created_at > Bid.publication_date, BidCarrier.created_at),
                else_=Bid.publication_date,
            ),
        )
        .select_from(BidCarrier)
        .join(Bid, Bid.id == BidCarrier.bid_id)
        .join(Demand, Demand.id == Bid.demand_id)
        .where(
            BidCarrier.carrier_company_id == company_id,
            Bid.status == "OPEN",
            Bid.deadline > now,
        ),
        *(
            _event(
                f"PROPOSAL_{status}",
                Bid.id,
                Proposal.code,
                company_name(Demand.company_id),
                Proposal.freight_value,
                ROUTE,
                Proposal.updated_at,
            )
            .select_from(Proposal)
            .join(Bid, Bid.id == Proposal.bid_id)
            .join(Demand, Demand.id == Bid.demand_id)
            .where(*own_proposal, Proposal.status == status)
            for status in ("SELECTED", "NOT_SELECTED")
        ),
        _event(
            "CONTRACT_CREATED",
            Contract.id,
            Contract.contract_number,
            company_name(Contract.company_id),
            Contract.freight_value,
            null(),
            Contract.created_at,
        ).where(
            Contract.carrier_company_id == company_id,
            Contract.carrier_branch_id == branch_id,
            Contract.status != "CANCELLED",
        ),
        *(
            _event(
                f"INVOICE_{kind}", *invoice_fields, null(), Invoice.updated_at
            ).where(Invoice.id.in_(visible), Invoice.status == status)
            for kind, status in (
                ("DIVERGENT", "DIVERGENT"),
                ("APPROVED", "APPROVED_FOR_PAYMENT"),
            )
        ),
        _event(
            "INVOICE_RETURNED",
            *invoice_fields,
            InvoiceCorrection.reason,
            InvoiceCorrection.created_at,
        )
        .select_from(InvoiceCorrection)
        .join(Invoice, Invoice.id == InvoiceCorrection.invoice_id)
        .where(Invoice.id.in_(visible), InvoiceCorrection.resubmitted_at.is_(None)),
        _event(
            "ISSUE_OPENED",
            Issue.id,
            Issue.code,
            null(),
            null(),
            null(),
            Issue.created_at,
        ).where(
            Issue.id.in_(_issues(db, profile, visible)),
            Issue.status.in_(["OPEN", "IN_PROGRESS"]),
        ),
    ]


def _issues(db, profile, visible_invoices):
    return (
        issues.scoped(db, profile)
        .where(Audit.invoice_id.in_(visible_invoices))
        .with_only_columns(Issue.id)
    )


def recent(db, profile, company_id, branch_id):
    scoped_members(db, profile, company_id, branch_id)
    now = datetime.now(UTC)
    source = (
        _shipper_events if profile.profile_type.value == "SHIPPER" else _carrier_events
    )
    events = union_all(*source(db, profile, company_id, branch_id, now)).subquery()
    rows = db.execute(
        select(events)
        .where(events.c.created_at >= now - WINDOW)
        .order_by(events.c.created_at.desc(), events.c.target_id)
        .limit(LIMIT)
    ).mappings()
    return [dict(row) for row in rows]
