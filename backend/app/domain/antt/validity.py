"""Separate checked regulatory dates from planning with known coefficients."""

from datetime import date
from typing import Literal

CalculationPurpose = Literal["CONFIRMED_DATE", "QUOTE_SIMULATION"]


def validity(
    operation_date: date,
    effective_from: date,
    effective_until: date | None,
    confirmed_through: date,
    purpose: CalculationPurpose,
) -> dict:
    if operation_date < effective_from or (
        effective_until and operation_date > effective_until
    ):
        raise ValueError("Não há tabela aplicável à data informada.")
    requires_revalidation = operation_date > confirmed_through
    if requires_revalidation and purpose != "QUOTE_SIMULATION":
        raise ValueError("Não há tabela validada e confirmada para a data informada.")
    return {
        "purpose": purpose,
        "reference_date": min(operation_date, confirmed_through).isoformat(),
        "requires_revalidation": requires_revalidation,
        "validity_note": (
            "Simulação para cotação com os coeficientes conhecidos. "
            f"Última conferência da versão: {confirmed_through:%d/%m/%Y}. "
            "A tabela pode mudar antes da data planejada; revalide os coeficientes "
            "antes da contratação e da operação. Este valor não comprova "
            "o piso vigente na data futura."
            if requires_revalidation
            else "Data coberta pela vigência e pela conferência da versão armazenada."
        ),
    }
