"""Explainable prospecting from the requesting shipper's own history only."""

from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app.models.administration import CompanyDetails, CompanyVehicleType
from app.models.company import Company
from app.models.contract import Contract
from app.models.fleet import FleetCapability
from app.models.master_data import Location
from app.models.quotation import Bid, BidCarrier, Demand, Proposal
from app.models.user_profile import ProfileType
from app.repositories.quotation import demand_query
from app.services.master_data import scoped_members
from app.services.quotation import commit, owned_bid


def prospect(db, profile, filters):
    if profile.profile_type != ProfileType.SHIPPER:
        raise HTTPException(403, "Prospecção disponível ao Embarcador.")
    members = scoped_members(db, profile, filters.company_id, filters.branch_id)
    visible = (
        demand_query(members)
        .where(
            Demand.company_id == filters.company_id,
            Demand.branch_id == filters.branch_id,
        )
        .with_only_columns(Demand.id)
    )
    query = (
        select(Proposal, Demand)
        .join(Bid, Proposal.bid_id == Bid.id)
        .join(Demand, Demand.id == Bid.demand_id)
        .where(Demand.id.in_(visible))
    )
    for key in ["origin", "destination"]:
        if value := getattr(filters, key):
            query = query.where(getattr(Demand, key).icontains(value, autoescape=True))
        if uf := getattr(filters, f"{key}_state"):
            location_id = getattr(Demand, f"{key}_location_id")
            recorded_state = (
                select(Location.state)
                .where(Location.id == location_id)
                .scalar_subquery()
            )
            label = func.upper(func.trim(getattr(Demand, key)))
            # Prefer structured UF; support old records with only a City/UF label.
            query = query.where(
                or_(
                    func.upper(recorded_state) == uf,
                    ((recorded_state.is_(None)) | (recorded_state == ""))
                    & or_(label == uf, label.endswith("/" + uf)),
                )
            )
    if filters.product_id:
        query = query.where(Demand.product_id == filters.product_id)
    if filters.vehicle_type_id:
        query = query.where(Proposal.vehicle_type_id == filters.vehicle_type_id)
    if filters.capacity_min:
        query = query.where(Proposal.available_capacity >= filters.capacity_min)
    if filters.available_on:
        query = query.where(
            Proposal.loading_availability <= filters.available_on,
            Proposal.validity_date >= filters.available_on,
        )
    grouped = {}
    for proposal, demand in db.execute(query):
        row = grouped.setdefault(
            proposal.carrier_company_id,
            {"proposals": [], "routes": set(), "capacity": proposal.available_capacity},
        )
        row["proposals"].append(proposal.id)
        row["routes"].add(f"{demand.origin} → {demand.destination}")
        row["capacity"] = max(row["capacity"], proposal.available_capacity)
    # Registered coverage is public commercial data, never another shipper's history.
    if not any(
        [
            filters.origin,
            filters.destination,
            filters.product_id,
            filters.capacity_min,
            filters.available_on,
        ]
    ):
        registered = (
            select(CompanyDetails)
            .join(Company)
            .where(Company.is_active.is_(True), Company.company_type == "CARRIER")
        )
        if filters.vehicle_type_id:
            registered = registered.where(
                CompanyDetails.company_id.in_(
                    select(CompanyVehicleType.company_id).where(
                        CompanyVehicleType.vehicle_type_id == filters.vehicle_type_id
                    )
                )
            )
        for details in db.scalars(registered):
            effective_coverage = details.effective_coverage_states
            if (
                effective_coverage
                or db.get(Company, details.company_id).code.startswith("ANTT-")
            ) and all(
                not state or state in effective_coverage
                for state in (filters.origin_state, filters.destination_state)
            ):
                grouped.setdefault(
                    details.company_id,
                    {"proposals": [], "routes": set(), "capacity": None},
                )
    declared = {}
    if not any(
        [
            filters.origin,
            filters.destination,
            filters.origin_state,
            filters.destination_state,
            filters.product_id,
        ]
    ):
        capabilities = select(FleetCapability).where(
            FleetCapability.is_active.is_(True)
        )
        if filters.vehicle_type_id:
            capabilities = capabilities.where(
                FleetCapability.vehicle_type_id == filters.vehicle_type_id
            )
        if filters.capacity_min:
            capabilities = capabilities.where(
                FleetCapability.capacity_t >= filters.capacity_min
            )
        if filters.available_on:
            # Unknown availability is not treated as a promise of availability.
            capabilities = capabilities.where(
                FleetCapability.available_from <= filters.available_on,
                FleetCapability.available_until >= filters.available_on,
            )
        for capability in db.scalars(capabilities):
            declared[capability.company_id] = max(
                declared.get(capability.company_id, 0), capability.capacity_t
            )
            grouped.setdefault(
                capability.company_id,
                {"proposals": [], "routes": set(), "capacity": None},
            )
    results = []
    for carrier_id, row in grouped.items():
        company = db.get(Company, carrier_id)
        if not company or not company.is_active:
            continue
        details = db.get(CompanyDetails, carrier_id)
        coverage = details.effective_coverage_states if details else []
        if (
            filters.state
            and filters.state not in coverage
            and not any("/" + filters.state in route for route in row["routes"])
        ):
            continue
        count = db.scalar(
            select(func.count())
            .select_from(Contract)
            .where(
                Contract.company_id == filters.company_id,
                Contract.branch_id == filters.branch_id,
                Contract.carrier_company_id == carrier_id,
                Contract.proposal_id.in_(row["proposals"]),
            )
        )
        results.append(
            {
                "carrier_company_id": str(carrier_id),
                "carrier_name": company.trade_name,
                "proposal_count": len(row["proposals"]),
                "contract_count": count,
                "historical_capacity": str(row["capacity"])
                if row["capacity"] is not None
                else None,
                "declared_capacity": str(declared[carrier_id])
                if carrier_id in declared
                else None,
                "coverage_states": coverage,
                "coverage_is_test": bool(details and details.coverage_is_test),
                "routes": sorted(row["routes"]),
                "explanation": f"{count} contrato(s) no histórico da filial."
                if row["proposals"]
                else "Capacidade comercial declarada; sem histórico nesta filial."
                if carrier_id in declared
                else "Cadastro ANTT de setembro de 2026; confirme situação e cobertura."
                if company.code.startswith("ANTT-")
                else "Cobertura cadastrada; sem histórico nesta filial.",
                "availability_note": "Capacidade histórica; confirmar na cotação.",
            }
        )
    results.sort(
        key=lambda r: (-r["contract_count"], -r["proposal_count"], r["carrier_name"])
    )
    start = (filters.page - 1) * filters.page_size
    return {
        "items": results[start : start + filters.page_size],
        "total": len(results),
        "summary": {
            "with_history": sum(1 for item in results if item["proposal_count"]),
            "with_coverage": sum(1 for item in results if item["coverage_states"]),
            "with_declared_capacity": sum(
                1 for item in results if item["declared_capacity"] is not None
            ),
        },
        "page": filters.page,
        "page_size": filters.page_size,
    }


def invite(db, profile, bid_id, carrier_id):
    if profile.profile_type != ProfileType.SHIPPER:
        raise HTTPException(403, "Somente o Embarcador convida transportadoras.")
    bid = owned_bid(db, profile, bid_id, lock=True)
    if bid.status not in {"DRAFT", "OPEN"} or (
        bid.status == "OPEN" and bid.deadline.replace(tzinfo=UTC) <= datetime.now(UTC)
    ):
        raise HTTPException(409, "Bid não recebe novos convites.")
    company = db.get(Company, carrier_id)
    if not company or not company.is_active or company.company_type != "CARRIER":
        raise HTTPException(422, "Transportadora indisponível.")
    if company.code.startswith("DEMO-PROSPECT-"):
        raise HTTPException(422, "Transportadora de demonstração não recebe convites.")
    existing = db.scalar(
        select(BidCarrier).where(
            BidCarrier.bid_id == bid_id, BidCarrier.carrier_company_id == carrier_id
        )
    )
    if existing is None:
        db.add(BidCarrier(bid_id=bid_id, carrier_company_id=carrier_id))
        commit(db)
    return {
        "bid_id": bid_id,
        "carrier_company_id": carrier_id,
        "invited": True,
        "created": existing is None,
    }
