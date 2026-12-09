"""Objective declared constraints only. Unknown information is never a match."""

from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select

from app.models.company import Branch
from app.models.fleet import FleetCapability
from app.models.master_data import VehicleType
from app.models.quotation import Bid, BidCarrier, Demand
from app.repositories.quotation import memberships
from app.services.vehicle_capacity import usable_capacity


def overall_status(checks):
    states = {check["status"] for check in checks}
    if "FAIL" in states:
        return "INCOMPATIBLE"
    return "PARTIAL" if "UNKNOWN" in states else "COMPATIBLE"


_STORED = object()


def evaluate(
    demand,
    capability,
    vehicle_type_id,
    loading_date,
    *,
    minimum_capacity=_STORED,
    capacity=_STORED,
):
    """``minimum_capacity``/``capacity`` default to the stored values; callers
    pass them already filtered by the plausible payload range (None = unknown)."""
    if minimum_capacity is _STORED:
        minimum_capacity = demand.minimum_vehicle_capacity_t
    if capacity is _STORED:
        capacity = capability.capacity_t if capability else None
    checks = []

    def add(code, status, message, expected=None, actual=None):
        checks.append(
            {
                "code": code,
                "status": status,
                "message": message,
                "expected": str(expected) if expected is not None else None,
                "actual": str(actual) if actual is not None else None,
            }
        )

    def requirement(code, expected, actual, matches, label):
        if expected is None:
            return
        result = (
            "UNKNOWN"
            if actual is None
            else "PASS"
            if matches(expected, actual)
            else "FAIL"
        )
        add(code, result, label, expected, actual)

    requirement(
        "VEHICLE_TYPE",
        demand.vehicle_type_id,
        vehicle_type_id,
        lambda e, a: e == a,
        "Tipo de veículo solicitado",
    )
    requirement(
        "IMPLEMENT",
        demand.required_implement_id,
        capability.implement_id if capability else None,
        lambda e, a: e == a,
        "Implemento exigido",
    )
    requirement(
        "VEHICLE_CAPACITY",
        minimum_capacity,
        capacity,
        lambda e, a: a >= e,
        "Capacidade mínima por veículo (t)",
    )
    requirement(
        "AXLES",
        demand.maximum_axle_count,
        capability.axle_count if capability else None,
        lambda e, a: a <= e,
        "Limite operacional de eixos",
    )
    if capability:
        add(
            "ACTIVE",
            "PASS" if capability.is_active else "FAIL",
            "Capacidade comercial ativa",
        )
        requirement(
            "DECLARED_TYPE",
            capability.vehicle_type_id,
            vehicle_type_id,
            lambda e, a: e == a,
            "Veículo da capacidade selecionada",
        )
        if capability.available_from:
            add(
                "AVAILABLE_FROM",
                "PASS" if loading_date >= capability.available_from else "FAIL",
                "Início da disponibilidade",
                capability.available_from,
                loading_date,
            )
        if capability.available_until:
            add(
                "AVAILABLE_UNTIL",
                "PASS" if loading_date <= capability.available_until else "FAIL",
                "Fim da disponibilidade",
                capability.available_until,
                loading_date,
            )
        if capability.restrictions:
            add("CARRIER_RESTRICTIONS", "UNKNOWN", capability.restrictions)
    else:
        add(
            "FLEET_NOT_DECLARED",
            "UNKNOWN",
            "Veículo sem capacidade cadastrada na frota da transportadora.",
        )
    if demand.vehicle_requirements:
        add("SHIPPER_RESTRICTIONS", "UNKNOWN", demand.vehicle_requirements)
    return {
        "status": overall_status(checks),
        "checks": checks,
        "evaluated_at": datetime.now(UTC).isoformat(),
        "method": "DECLARED_CONSTRAINTS_V1",
        "limitation": "Capacidade por veículo não equivale ao volume total contratado. "
        "Texto livre exige conferência humana.",
    }


def assess(db, profile, bid_id, payload):
    from app.services.quotation import opportunity

    opportunity(db, profile, bid_id)
    member = next(
        (m for m in memberships(db, profile) if m.id == payload.membership_id), None
    )
    if not member or (
        member.branch_id and member.branch_id != payload.carrier_branch_id
    ):
        raise HTTPException(403, "Vínculo empresarial não autorizado.")
    branch = db.get(Branch, payload.carrier_branch_id)
    if not branch or not branch.is_active or branch.company_id != member.company_id:
        raise HTTPException(403, "Filial não autorizada.")
    if not db.scalar(
        select(BidCarrier.id).where(
            BidCarrier.bid_id == bid_id,
            BidCarrier.carrier_company_id == member.company_id,
        )
    ):
        raise HTTPException(403, "Empresa não convidada para a cotação.")
    capability = None
    if payload.fleet_capability_id:
        capability = db.scalar(
            select(FleetCapability).where(
                FleetCapability.id == payload.fleet_capability_id,
                FleetCapability.company_id == member.company_id,
            )
        )
        if not capability:
            raise HTTPException(404, "Capacidade não encontrada nesta transportadora.")
    demand = db.get(Demand, db.get(Bid, bid_id).demand_id)
    # Implausible stated capacities (legacy data) are never compared.
    minimum = usable_capacity(
        db, demand.vehicle_type_id, demand.minimum_vehicle_capacity_t
    )

    def fleet_capacity(item):
        if item is None:
            return None
        return usable_capacity(db, item.vehicle_type_id, item.capacity_t)

    result = evaluate(
        demand,
        capability,
        payload.vehicle_type_id,
        payload.loading_availability,
        minimum_capacity=minimum,
        capacity=fleet_capacity(capability),
    )
    for vehicle_type_id in payload.other_vehicle_type_ids:
        # Every vehicle offered has to meet the same requirements.
        other = db.scalar(
            select(FleetCapability)
            .where(
                FleetCapability.company_id == member.company_id,
                FleetCapability.vehicle_type_id == vehicle_type_id,
                FleetCapability.is_active.is_(True),
            )
            .order_by(FleetCapability.capacity_t.desc(), FleetCapability.id)
            .limit(1)
        )
        vehicle = db.get(VehicleType, vehicle_type_id)
        checks = evaluate(
            demand,
            other,
            vehicle_type_id,
            payload.loading_availability,
            minimum_capacity=minimum,
            capacity=fleet_capacity(other),
        )["checks"]
        result["checks"] += [
            check
            | {
                "code": f"{check['code']}:{vehicle_type_id}",
                "message": f"{vehicle.name if vehicle else 'Veículo'}: "
                f"{check['message']}",
            }
            for check in checks
            if check["code"] != "SHIPPER_RESTRICTIONS"
        ]
        result["status"] = overall_status(result["checks"])
    # Old integrations without structured requirements keep their submission contract.
    # Their assessment remains PARTIAL, never silently COMPATIBLE.
    result["requires_acknowledgment"] = result["status"] == "PARTIAL" and bool(
        capability
        or demand.required_implement_id
        or demand.minimum_vehicle_capacity_t
        or demand.maximum_axle_count
        or demand.vehicle_requirements
    )
    return result
