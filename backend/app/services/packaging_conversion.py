from decimal import Decimal


def calculate_package_quantity(
    quantity: Decimal,
    unit_code: str,
    nominal_weight_kg: Decimal | None,
    count_unit_symbol: str | None = None,
    *,
    measurement_dimension: str = "MASS",
    nominal_capacity: Decimal | None = None,
    capacity_unit_symbol: str | None = None,
    density_kg_per_l: Decimal | None = None,
) -> Decimal | None:
    code = unit_code.strip().upper()
    if count_unit_symbol and code == count_unit_symbol.strip().upper():
        return quantity if quantity == quantity.to_integral_value() else None
    dimension = measurement_dimension.strip().upper()
    if dimension == "MASS":
        if nominal_weight_kg is None:
            return None
        if code in {"TON", "T"}:
            base_quantity = quantity * Decimal("1000")
        elif code == "KG":
            base_quantity = quantity
        else:
            return None
        package_capacity = nominal_weight_kg
    elif dimension == "VOLUME":
        if nominal_capacity is None or (capacity_unit_symbol or "").upper() != "L":
            return None
        if code == "L":
            base_quantity = quantity
        elif code == "KG" and density_kg_per_l is not None:
            base_quantity = quantity / density_kg_per_l
        elif code in {"TON", "T"} and density_kg_per_l is not None:
            base_quantity = quantity * Decimal("1000") / density_kg_per_l
        else:
            return None
        package_capacity = nominal_capacity
    else:
        return None
    packages = base_quantity / package_capacity
    return packages if packages == packages.to_integral_value() else None
