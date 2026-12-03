"""Typical net payload of a vehicle, used only when no capacity was stated.

Legal gross weight minus the tare of a common composition, in tonnes, by
vehicle category and axle count. The carrier's fleet capacity or the demand's
minimum capacity per vehicle always take precedence over these values.
"""

from decimal import Decimal

TYPICAL_PAYLOAD_T = {
    ("LIGHT", 2): Decimal("3"),
    ("RIGID", 2): Decimal("6"),
    ("RIGID", 3): Decimal("14"),
    ("RIGID", 4): Decimal("18"),
    ("COMBINATION", 5): Decimal("27"),
    ("COMBINATION", 6): Decimal("32"),
    ("COMBINATION", 7): Decimal("37"),
    ("COMBINATION", 9): Decimal("48"),
}


def typical_payload(vehicle) -> Decimal | None:
    if vehicle is None:
        return None
    return TYPICAL_PAYLOAD_T.get((vehicle.category, vehicle.axle_count))
