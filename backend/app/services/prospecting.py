"""Potential carriers from public declarations and scoped shipper history."""

from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app.models.administration import CompanyDetails, CompanyVehicleType
from app.models.company import Company
from app.models.contract import Contract
from app.models.fleet import FleetCapability
from app.models.master_data import Location, VehicleType
from app.models.quotation import Bid, BidCarrier, Demand, Proposal
from app.models.user_profile import ProfileType
from app.repositories.quotation import demand_query
from app.services.master_data import scoped_members
from app.services.quotation import commit, owned_bid
from app.services.sorting import sorted_rows

SORT_COLUMNS = {
    "carrier": lambda row: row["carrier_name"].casefold(),
    "evidence": lambda row: (row["proposal_count"], len(row["coverage_states"])),
    "capacity": lambda row: (
        Decimal(row["declared_capacity"]) if row["declared_capacity"] else None
    ),
}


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
    # Public declarations can complement, never expose, other shippers' history.
    # Capacity, vehicle and availability must match the SAME capability record.
    capabilities = select(FleetCapability).where(FleetCapability.is_active.is_(True))
    if filters.vehicle_type_id:
        capabilities = capabilities.where(
            FleetCapability.vehicle_type_id == filters.vehicle_type_id
        )
    all_capabilities = {}
    for item in db.scalars(capabilities):
        all_capabilities.setdefault(item.company_id, []).append(item)
    registered_capacity = {}
    for carrier_id, items in all_capabilities.items():
        matching = [
            item.capacity_t
            for item in items
            if not filters.capacity_min or item.capacity_t >= filters.capacity_min
        ]
        if matching:
            registered_capacity[carrier_id] = max(matching)
    if filters.capacity_min:
        capabilities = capabilities.where(
            FleetCapability.capacity_t >= filters.capacity_min
        )
    if filters.available_on:
        capabilities = capabilities.where(
            FleetCapability.available_from <= filters.available_on,
            FleetCapability.available_until >= filters.available_on,
        )
    declared = {}
    for capability in db.scalars(capabilities):
        declared[capability.company_id] = max(
            declared.get(capability.company_id, 0), capability.capacity_t
        )
    vehicles = {}
    for carrier_id, vehicle_id, name in db.execute(
        select(
            CompanyVehicleType.company_id,
            CompanyVehicleType.vehicle_type_id,
            VehicleType.name,
        )
        .join(VehicleType, VehicleType.id == CompanyVehicleType.vehicle_type_id)
        .where(VehicleType.is_active.is_(True))
    ):
        vehicles.setdefault(carrier_id, {})[vehicle_id] = name
    for carrier_id, vehicle_id, name in db.execute(
        select(
            FleetCapability.company_id,
            FleetCapability.vehicle_type_id,
            VehicleType.name,
        )
        .join(VehicleType, VehicleType.id == FleetCapability.vehicle_type_id)
        .where(FleetCapability.is_active.is_(True), VehicleType.is_active.is_(True))
    ):
        vehicles.setdefault(carrier_id, {})[vehicle_id] = name
    companies = (
        select(Company, CompanyDetails)
        .outerjoin(CompanyDetails, CompanyDetails.company_id == Company.id)
        .where(Company.is_active.is_(True), Company.company_type == "CARRIER")
    )
    if filters.q.strip():
        value = filters.q.strip()
        conditions = [
            column.icontains(value, autoescape=True)
            for column in (
                Company.trade_name,
                Company.legal_name,
                Company.code,
                Company.tax_id,
            )
        ]
        digits = "".join(character for character in value if character.isdigit())
        if digits and all(
            character.isdigit() or character in "./- " for character in value
        ):
            tax_id = Company.tax_id
            for punctuation in ".-/ ":
                tax_id = func.replace(tax_id, punctuation, "")
            conditions.append(tax_id.contains(digits, autoescape=True))
        companies = companies.where(or_(*conditions))
    proposal_ids = [
        proposal for row in grouped.values() for proposal in row["proposals"]
    ]
    contract_counts = (
        dict(
            db.execute(
                select(Contract.carrier_company_id, func.count())
                .where(
                    Contract.company_id == filters.company_id,
                    Contract.branch_id == filters.branch_id,
                    Contract.proposal_id.in_(proposal_ids),
                )
                .group_by(Contract.carrier_company_id)
            ).all()
        )
        if proposal_ids
        else {}
    )
    results = []
    for company, details in db.execute(companies):
        carrier_id = company.id
        historical = grouped.get(carrier_id)
        if filters.history_only and not historical:
            continue
        coverage = details.coverage_states if details else []
        official = company.code.startswith("ANTT-")
        coverage_matches = all(
            not state or state in coverage
            for state in (
                filters.origin_state,
                filters.destination_state,
                filters.state,
            )
        )
        # A city alone cannot be inferred from a state-level declaration.
        city_has_state = all(
            not getattr(filters, side) or getattr(filters, side + "_state")
            for side in ("origin", "destination")
        )
        vehicle_matches = (
            not filters.vehicle_type_id
            or filters.vehicle_type_id in vehicles.get(carrier_id, {})
            or bool(all_capabilities.get(carrier_id))
        )
        candidate_capabilities = all_capabilities.get(carrier_id, [])
        potential_capacity = filters.include_unconfirmed and (
            not candidate_capabilities
            or any(
                (not filters.capacity_min or item.capacity_t >= filters.capacity_min)
                and (
                    not filters.available_on
                    or (
                        (
                            item.available_from is None
                            or item.available_from <= filters.available_on
                        )
                        and (
                            item.available_until is None
                            or item.available_until >= filters.available_on
                        )
                    )
                )
                for item in candidate_capabilities
            )
        )
        capacity_matches = (
            not (filters.capacity_min or filters.available_on)
            or carrier_id in declared
            or potential_capacity
        )
        public_match = bool(details or official or carrier_id in declared) and (
            coverage_matches and city_has_state and vehicle_matches and capacity_matches
        )
        if not historical and not public_match:
            continue
        if (
            historical
            and filters.state
            and filters.state not in coverage
            and not any("/" + filters.state in route for route in historical["routes"])
        ):
            if not public_match:
                continue
            historical = None
        proposals = historical["proposals"] if historical else []
        count = contract_counts.get(carrier_id, 0) if historical else 0
        evidence = []
        if historical:
            evidence.append(
                {
                    "kind": "BRANCH_HISTORY",
                    "label": "Histórico da filial",
                    "detail": (
                        f"{len(proposals)} proposta(s) e {count} contrato(s) "
                        "nos critérios consultados."
                    ),
                }
            )
        if public_match and coverage:
            evidence.append(
                {
                    "kind": "DECLARED_COVERAGE",
                    "label": "Cobertura declarada",
                    "detail": ", ".join(coverage),
                }
            )
        if carrier_id in registered_capacity:
            evidence.append(
                {
                    "kind": "DECLARED_CAPACITY",
                    "label": "Capacidade declarada",
                    "detail": (
                        f"{registered_capacity[carrier_id]} t; "
                        "não representa soma da frota "
                        "nem reserva de veículo."
                    ),
                }
            )
        if official:
            evidence.append(
                {
                    "kind": "OFFICIAL_DIRECTORY",
                    "label": "Cadastro público ANTT",
                    "detail": (
                        "Cadastro ANTT: snapshot de setembro de 2026; "
                        "não é consulta atual "
                        "do RNTRC nem homologação."
                    ),
                }
            )
        if not evidence:
            evidence.append(
                {
                    "kind": "PLATFORM_REGISTRY",
                    "label": "Cadastro na plataforma",
                    "detail": (
                        "Dados cadastrais; cobertura e disponibilidade "
                        "precisam ser confirmadas."
                    ),
                }
            )
        limitations = []
        if coverage and not historical:
            limitations.append(
                "Cobertura por UF não comprova atendimento ao município ou à rota."
            )
        if historical:
            limitations.append(
                "Histórico não comprova capacidade ou disponibilidade atual."
            )
        if filters.product_id:
            limitations.append(
                "Produto verificado no histórico da filial."
                if historical
                else (
                    "Produto não comprovado pelo cadastro; "
                    "confirmar com a transportadora."
                )
            )
        if official:
            limitations.append(
                "Confirme a situação atual do RNTRC antes da contratação."
            )
        results.append(
            {
                "carrier_company_id": str(carrier_id),
                "carrier_name": company.trade_name,
                "legal_name": company.legal_name,
                "tax_id": company.tax_id,
                "city": details.city if details else "",
                "state": details.state if details else "",
                "rntrc": company.code.removeprefix("ANTT-") if official else None,
                "proposal_count": len(proposals),
                "contract_count": count,
                "historical_capacity": str(historical["capacity"])
                if historical
                else None,
                "declared_capacity": str(registered_capacity[carrier_id])
                if carrier_id in registered_capacity
                else None,
                "coverage_states": coverage,
                "coverage_is_test": False,
                "development_coverage_ignored": bool(
                    details and details.test_coverage_states is not None
                ),
                "vehicle_types": sorted(vehicles.get(carrier_id, {}).values()),
                "routes": sorted(historical["routes"]) if historical else [],
                "evidence": evidence,
                "limitations": limitations,
                "geographic_match": "HISTORICAL_ROUTE"
                if historical
                else "DECLARED_STATES"
                if coverage
                else "UNKNOWN",
                "explanation": evidence[0]["detail"],
                "unconfirmed_criteria": (
                    (
                        ["Produto não confirmado"]
                        if filters.product_id and not historical
                        else []
                    )
                    + (
                        ["Atendimento aos municípios não confirmado"]
                        if (filters.origin or filters.destination) and not historical
                        else []
                    )
                    + (
                        ["Capacidade para a operação não confirmada"]
                        if filters.capacity_min
                        and carrier_id not in registered_capacity
                        and not historical
                        else []
                    )
                    + (
                        ["Disponibilidade na data não confirmada"]
                        if filters.available_on and carrier_id not in declared
                        else []
                    )
                ),
                "availability_note": (
                    "Disponibilidade declarada na data consultada; "
                    "reconfirmar na cotação."
                )
                if filters.available_on and carrier_id in declared
                else "Disponibilidade atual não confirmada.",
                "can_invite": not company.code.startswith("DEMO-PROSPECT-"),
                "invitation_block_reason": (
                    "Cadastro de demonstração não recebe convites."
                )
                if company.code.startswith("DEMO-PROSPECT-")
                else "",
            }
        )
    results.sort(
        key=lambda row: (
            -row["contract_count"],
            -row["proposal_count"],
            row["carrier_name"],
            row["carrier_company_id"],
        )
    )
    if filters.sort:
        results = sorted_rows(results, filters.sort, SORT_COLUMNS)
    start = (filters.page - 1) * filters.page_size
    return {
        "items": results[start : start + filters.page_size],
        "total": len(results),
        "summary": {
            "with_history": sum(bool(item["proposal_count"]) for item in results),
            "with_coverage": sum(bool(item["coverage_states"]) for item in results),
            "with_declared_capacity": sum(
                item["declared_capacity"] is not None for item in results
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
