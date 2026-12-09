"""Typical net payload of a vehicle and the plausible range of a stated capacity.

Legal gross weight minus the tare of a common composition, in tonnes, by
vehicle category and axle count. The carrier's fleet capacity or the demand's
minimum capacity per vehicle take precedence over these values, but only when
they are plausible for the vehicle: a capacity outside the range below is a
typing error (0,001 t instead of 48 t) and must never be used to count
vehicles or split values.
"""

from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal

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

# A stated capacity is plausible from 25 % to 120 % of the typical payload,
# never below 1 t. Without a typical payload, any road vehicle: 1 t to 60 t.
MINIMUM_SHARE = Decimal("0.25")
MAXIMUM_SHARE = Decimal("1.2")
FLOOR_T = Decimal("1")
UNKNOWN_RANGE_T = (Decimal("1"), Decimal("60"))
# Above this many vehicles a total floor is not a meaningful reference.
MAX_VEHICLES = 1000


def typical_payload(vehicle) -> Decimal | None:
    if vehicle is None:
        return None
    return TYPICAL_PAYLOAD_T.get((vehicle.category, vehicle.axle_count))


def plausible_payload_range(vehicle) -> tuple[Decimal, Decimal]:
    """(minimum, maximum) capacity in whole tonnes accepted for ``vehicle``."""
    typical = typical_payload(vehicle)
    if typical is None:
        return UNKNOWN_RANGE_T
    low = (typical * MINIMUM_SHARE).to_integral_value(rounding=ROUND_FLOOR)
    high = (typical * MAXIMUM_SHARE).to_integral_value(rounding=ROUND_CEILING)
    return max(FLOOR_T, low), high


def is_plausible_payload(vehicle, capacity) -> bool:
    if capacity is None:
        return False
    low, high = plausible_payload_range(vehicle)
    return low <= Decimal(capacity) <= high


def payload_range_message(vehicle) -> str:
    low, high = plausible_payload_range(vehicle)
    name = vehicle.name if vehicle is not None else "o veículo"
    return (
        f"Capacidade por veículo fora do esperado para {name} "
        f"(entre {low:f} e {high:f} t)."
    )
