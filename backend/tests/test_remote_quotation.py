"""Opt-in PostgreSQL integration: real SQL, outer rollback, no Auth bypass in app.

PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_remote_quotation.py -q --tb=no
Never use verbose tracebacks with a private remote DATABASE_URL.
"""

import json
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.session import get_database_url, get_engine
from app.models.company import CompanyMembership
from app.models.master_data import (
    Location,
    Packaging,
    Product,
    ProductPackaging,
    Route,
    Unit,
    VehicleType,
)
from app.models.user_profile import UserProfile
from app.schemas.audit import AuditRun
from app.schemas.cte import CteInput
from app.schemas.invoice import InvoiceInput
from app.schemas.quotation import BidInput, DemandInput, ProposalInput
from app.schemas.selection import ReverseInput, SelectInput
from app.services.audits import run as run_audit
from app.services.audits import view as audit_view
from app.services.contracts import activate, from_selection
from app.services.contracts import view as contract_view
from app.services.ctes import create as create_cte
from app.services.ctes import owned as owned_cte
from app.services.invoices import create as create_invoice
from app.services.invoices import transition as transition_invoice
from app.services.invoices import view as invoice_view
from app.services.proposal_selection import (
    comparison,
    reverse_selection,
    select_proposal,
    selection_history,
)
from app.services.quotation import (
    create_bid,
    create_demand,
    publish_bid,
    submit_proposal,
)
from app.services.quotation_views import demand_view, opportunity_view


@pytest.mark.skipif(
    os.getenv("PROA_TEST_REMOTE") != "1", reason="Explicit remote opt-in"
)
def test_remote_transactional_flow():
    demo_file = Path(__file__).resolve().parents[2] / ".tmp/final-demo-private.json"
    if not demo_file.exists():
        pytest.skip("Prepare isolated demo profiles before remote validation")
    actors = json.loads(demo_file.read_text())["actors"]
    url = get_database_url()
    assert "onadhoczucasiejcvoui" in ((url.host or "") + (url.username or ""))
    with get_engine().connect() as connection:
        transaction = connection.begin()
        try:
            with Session(
                bind=connection, join_transaction_mode="create_savepoint"
            ) as db:
                assert (
                    db.scalar(text("select version_num from alembic_version"))
                    == ScriptDirectory.from_config(
                        Config("alembic.ini")
                    ).get_current_head()
                )
                profiles = []
                for auth_id in [
                    actors["SHIPPER"]["auth_user_id"],
                    actors["CARRIER"]["auth_user_id"],
                ]:
                    profiles.append(
                        db.scalar(
                            select(UserProfile).where(
                                UserProfile.auth_user_id == UUID(auth_id)
                            )
                        )
                    )
                shipper, carrier = profiles
                sm = db.scalar(
                    select(CompanyMembership).where(
                        CompanyMembership.user_profile_id == shipper.id
                    )
                )
                cm = db.scalar(
                    select(CompanyMembership).where(
                        CompanyMembership.user_profile_id == carrier.id
                    )
                )
                scope = dict(company_id=sm.company_id, created_by=shipper.id)
                prefix = str(uuid4())[:8]
                origin = Location(
                    **scope,
                    code=prefix + "-O",
                    name="Origem transacional",
                    location_type="WAREHOUSE",
                )
                destination = Location(
                    **scope,
                    code=prefix + "-D",
                    name="Destino transacional",
                    location_type="PORT",
                )
                packaging = Packaging(
                    **scope, code=prefix + "-P", name="Embalagem transacional"
                )
                product = Product(
                    **scope, code=prefix + "-G", name="Produto transacional"
                )
                db.add_all([origin, destination, packaging, product])
                db.flush()
                db.add(
                    ProductPackaging(
                        product_id=product.id,
                        packaging_id=packaging.id,
                        company_id=sm.company_id,
                    )
                )
                db.flush()
                unit = db.scalar(select(Unit).where(Unit.code == "TON"))
                route = Route(
                    **scope,
                    code=prefix + "-R",
                    name="Rota transacional",
                    origin_location_id=origin.id,
                    destination_location_id=destination.id,
                )
                db.add(route)
                db.flush()
                today = datetime.now(UTC).date()
                demand = create_demand(
                    db,
                    shipper,
                    DemandInput(
                        company_id=sm.company_id,
                        branch_id=sm.branch_id,
                        origin_location_id=origin.id,
                        destination_location_id=destination.id,
                        product_id=product.id,
                        packaging_id=packaging.id,
                        unit_id=unit.id,
                        route_id=route.id,
                        origin="Joinville/SC — teste transacional",
                        destination="Itajaí/SC",
                        product="Validação técnica",
                        packaging="Teste",
                        volume="96",
                        loading_date=today + timedelta(days=10),
                        loading_end_date=today + timedelta(days=11),
                        payment_terms="30 dias",
                    ),
                )
                bid = create_bid(
                    db,
                    shipper,
                    demand.id,
                    BidInput(
                        deadline=datetime.now(UTC) + timedelta(days=2),
                        carrier_company_ids=[cm.company_id],
                    ),
                )
                publish_bid(db, shipper, bid.id)
                assert opportunity_view(db, bid, [cm])["my_proposals"] == []
                proposal = submit_proposal(
                    db,
                    carrier,
                    bid.id,
                    ProposalInput(
                        membership_id=cm.id,
                        carrier_branch_id=cm.branch_id,
                        freight_value="51840",
                        available_capacity="96",
                        vehicle_type_id=db.scalar(
                            select(VehicleType.id).where(VehicleType.code == "CARRETA")
                        ),
                        validity_date=today + timedelta(days=5),
                        loading_availability=today + timedelta(days=10),
                    ),
                )
                assert comparison(db, shipper, bid.id)["proposals"][0]["can_select"]
                decision = select_proposal(
                    db,
                    shipper,
                    proposal.id,
                    SelectInput(
                        bid_id=bid.id, justification="Validação transacional 2D"
                    ),
                )
                assert decision.decision_snapshot["freight_value"] == "51840.00"
                assert bid.status == "AWARDED"
                reverse_selection(
                    db, shipper, bid.id, ReverseInput(reason="Validação de reversão")
                )
                assert bid.status == "UNDER_REVIEW"
                assert len(selection_history(db, shipper, bid.id)["history"]) == 1
                select_proposal(
                    db,
                    shipper,
                    proposal.id,
                    SelectInput(bid_id=bid.id, justification="Nova decisão"),
                )
                assert len(selection_history(db, shipper, bid.id)["history"]) == 2
                latest = selection_history(db, shipper, bid.id)["active"]
                contract = from_selection(db, shipper, latest.id)
                assert contract.bid_selection_id == latest.id
                assert from_selection(db, shipper, latest.id).id == contract.id
                activate(db, shipper, contract.id)
                assert contract_view(contract)["remaining_volume"] == "96.000"
                document = create_cte(
                    db,
                    shipper,
                    CteInput(
                        contract_id=contract.id,
                        number="DEV-TRANSACTIONAL",
                        issue_date=contract.valid_from,
                        volume="48",
                        freight_value="27000",
                    ),
                )
                assert owned_cte(db, carrier, document.id).id == document.id
                assert contract_view(contract)["remaining_volume"] == "48.000"
                invoice = create_invoice(
                    db,
                    carrier,
                    InvoiceInput(
                        request_id=uuid4(),
                        due_date=contract.valid_until,
                        cte_ids=[document.id],
                    ),
                )
                assert invoice_view(db, invoice)["difference"] == "0.00"
                transition_invoice(db, carrier, invoice.id, "SUBMITTED")
                audit_request = AuditRun(request_id=uuid4())
                audit = run_audit(db, shipper, invoice.id, audit_request)
                assert audit.status == "DIVERGENT"
                assert audit_view(db, audit)["can_approve"] is False
                assert run_audit(db, shipper, invoice.id, audit_request).id == audit.id
                assert str(proposal.price_per_ton) == "540.00"
                assert demand_view(db, demand)["proposal_count"] == 1
                assert len(opportunity_view(db, bid, [cm])["my_proposals"]) == 1
        finally:
            transaction.rollback()
