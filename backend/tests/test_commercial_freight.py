from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.domain.antt.commercial import calculate_commercial
from app.domain.antt.schemas import CommercialInput


def test_commercial_formula_preserves_full_precision_between_cells():
    result = calculate_commercial(
        distance=Decimal("1000"), radius=Decimal("100"),
        ccd=Decimal("9.4114"), cc=Decimal("903.32"),
        weight=Decimal("48"), divisor=Decimal("0.88"), toll=Decimal("0"),
    )
    assert result["driver"] == Decimal("11255.86")
    assert result["carrier"] == Decimal("12790.75")
    assert result["carrier_per_ton"] == Decimal("266.47")
    assert result["company_per_ton"] == Decimal("280.28")


@pytest.mark.parametrize("weight,divisor", [("0", "0.88"), ("48", "0")])
def test_commercial_rejects_zero_divisors(weight, divisor):
    with pytest.raises(ValueError):
        calculate_commercial(
            distance=Decimal("1000"), radius=Decimal("100"),
            ccd=Decimal("9.4114"), cc=Decimal("903.32"),
            weight=Decimal(weight), divisor=Decimal(divisor), toll=Decimal("0"),
        )


def test_commercial_rejects_percentages_that_eliminate_divisor():
    with pytest.raises(ValidationError):
        CommercialInput(
            company_id="00000000-0000-0000-0000-000000000001",
            branch_id="00000000-0000-0000-0000-000000000002",
            calculation_id="00000000-0000-0000-0000-000000000003",
            radius_km="0", weight_t="48", icms_percent="50", margin_percent="50",
        )


def test_reference_scenario_uses_illustrative_official_coefficients():
    result = calculate_commercial(
        distance=Decimal("1396"), radius=Decimal("50"),
        ccd=Decimal("8.2316"), cc=Decimal("820.34"),
        weight=Decimal("37"), divisor=Decimal("0.88"), toll=Decimal("1143.20"),
    )
    assert result == {
        "driver": Decimal("12723.23"),
        "driver_per_ton": Decimal("343.87"),
        "carrier": Decimal("15601.42"),
        "carrier_per_ton": Decimal("421.66"),
        "company_per_ton": Decimal("443.50"),
    }
