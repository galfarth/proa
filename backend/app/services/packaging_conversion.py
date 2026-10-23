from decimal import Decimal


def calculate_package_quantity(
    quantity: Decimal,
    unit_code: str,
    nominal_weight_kg: Decimal | None,
    count_unit_symbol: str | None = None,
) -> Decimal | None:
    if nominal_weight_kg is None:
        return None
    code = unit_code.strip().upper()
    if count_unit_symbol and code == count_unit_symbol.strip().upper():
        return quantity if quantity == quantity.to_integral_value() else None
    if code in {"TON", "T"}:
        total_kg = quantity * Decimal("1000")
    elif code == "KG":
        total_kg = quantity
    else:
        return None
    packages = total_kg / nominal_weight_kg
    return packages if packages == packages.to_integral_value() else None
