"""Brazilian identifiers for optional public lookups, not save preconditions."""

import re


def postal_code(value: str) -> str:
    value = value.strip().replace("-", "")
    if not re.fullmatch(r"[0-9]{8}", value) or value == "00000000":
        raise ValueError("Informe um CEP de 8 dígitos.")
    return value


def cnpj(value: str) -> str:
    value = re.sub(r"[./\s-]", "", value).upper()
    if not re.fullmatch(r"[A-Z0-9]{12}[0-9]{2}", value) or len(set(value)) == 1:
        raise ValueError("CNPJ inválido.")
    base = value[:12]
    for weights in (
        [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
        [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
    ):
        remainder = (
            sum((ord(c) - 48) * w for c, w in zip(base, weights, strict=True)) % 11
        )
        base += str(0 if remainder < 2 else 11 - remainder)
    if base != value:
        raise ValueError("CNPJ inválido.")
    return value
