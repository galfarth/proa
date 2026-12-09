"""List stored vehicle capacities outside the plausible payload range.

Read-only: nothing is changed. Run from backend/:
    .venv/bin/python -m scripts.audit_vehicle_capacity
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.domain.vehicle_payload import is_plausible_payload, plausible_payload_range
from app.models.company import Company
from app.models.fleet import FleetCapability
from app.models.master_data import VehicleType
from app.models.quotation import Demand


def describe(vehicle, capacity):
    low, high = plausible_payload_range(vehicle)
    name = vehicle.name if vehicle else "sem tipo de veículo"
    return f"{capacity} t | {name} (faixa {low}–{high} t)"


def main():
    with Session(get_engine()) as db:
        companies = {c.id: c.trade_name for c in db.scalars(select(Company))}
        vehicles = {v.id: v for v in db.scalars(select(VehicleType))}

        demands = [
            d
            for d in db.scalars(
                select(Demand).where(Demand.minimum_vehicle_capacity_t.is_not(None))
            )
            if not is_plausible_payload(
                vehicles.get(d.vehicle_type_id), d.minimum_vehicle_capacity_t
            )
        ]
        print(f"Demandas fora da faixa: {len(demands)}")
        for d in demands:
            vehicle = vehicles.get(d.vehicle_type_id)
            print(
                f"  {d.code} | {d.status} | {companies.get(d.company_id, '?')} | "
                + describe(vehicle, d.minimum_vehicle_capacity_t)
            )

        fleet = [
            f
            for f in db.scalars(select(FleetCapability))
            if not is_plausible_payload(vehicles.get(f.vehicle_type_id), f.capacity_t)
        ]
        print(f"Itens de frota fora da faixa: {len(fleet)}")
        for f in fleet:
            vehicle = vehicles.get(f.vehicle_type_id)
            state = "ativo" if f.is_active else "inativo"
            print(
                f"  {f.id} | {state} | {companies.get(f.company_id, '?')} | "
                + describe(vehicle, f.capacity_t)
            )


if __name__ == "__main__":
    main()
