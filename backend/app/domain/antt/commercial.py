"""Spreadsheet-style commercial composition, separate from the legal floor."""

from decimal import ROUND_HALF_UP, Decimal


def calculate_commercial(*, distance: Decimal, radius: Decimal, ccd: Decimal,
                         cc: Decimal, weight: Decimal, divisor: Decimal,
                         toll: Decimal) -> dict[str, Decimal]:
    values = (distance, radius, ccd, cc, weight, divisor, toll)
    if not all(value.is_finite() for value in values):
        raise ValueError("Os valores devem ser finitos.")
    if distance <= 0 or weight <= 0 or divisor <= 0:
        raise ValueError("Distância, peso e divisor devem ser positivos.")
    if any(value < 0 for value in (radius, ccd, cc, toll)):
        raise ValueError("Raio, coeficientes e pedágio não podem ser negativos.")
    driver = (distance + radius) * ccd + cc
    carrier = driver / divisor + toll
    cents = Decimal("0.01")
    def rounded(value: Decimal) -> Decimal:
        return value.quantize(cents, rounding=ROUND_HALF_UP)
    return {
        "driver": rounded(driver),
        "driver_per_ton": rounded(driver / weight),
        "carrier": rounded(carrier),
        "carrier_per_ton": rounded(carrier / weight),
        "company_per_ton": rounded(carrier / weight / Decimal("0.95075")),
    }
