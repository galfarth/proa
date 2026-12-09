"""Input validation of a stated capacity per vehicle (see domain.vehicle_payload)."""

from fastapi import HTTPException

from app.domain.vehicle_payload import is_plausible_payload, payload_range_message
from app.models.master_data import VehicleType


def require_plausible_capacity(db, vehicle_type_id, capacity, field):
    """422 when ``capacity`` (t) is implausible for the vehicle type; None passes.

    The error names ``field`` the way Pydantic does, so the form shows it inline.
    """
    if capacity is None:
        return
    vehicle = db.get(VehicleType, vehicle_type_id) if vehicle_type_id else None
    if not is_plausible_payload(vehicle, capacity):
        message = payload_range_message(vehicle)
        raise HTTPException(
            422,
            [
                {
                    "loc": ["body", field],
                    "msg": f"Value error, {message}",
                    "type": "value_error",
                }
            ],
        )


def usable_capacity(db, vehicle_type_id, capacity):
    """The stated capacity when plausible for the vehicle type, otherwise None."""
    if capacity is None:
        return None
    vehicle = db.get(VehicleType, vehicle_type_id) if vehicle_type_id else None
    return capacity if is_plausible_payload(vehicle, capacity) else None
