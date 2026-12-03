"""Deterministic audit checks; undefined pricing never becomes an invented total."""

import unicodedata
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from sqlalchemy import select

from app.models.bid_selection import BidSelection
from app.models.contract import Contract
from app.models.invoice import InvoiceCte
from app.services.contracts import route_reference
from app.services.generated_ctes import expected_piece_freight


def normalized(value):
    return "".join(
        c for c in unicodedata.normalize("NFKD", value or "").casefold() if c.isalnum()
    )


def same_amount(left, right):
    try:
        return Decimal(str(left)) == Decimal(str(right))
    except (InvalidOperation, ValueError):
        return False


def expected_freight(contract, doc):
    """Freight the contract defines for this CT-e, or None when it is undefined."""
    imported = doc.imported_data or {}
    if (
        contract.pricing_basis == "PER_TON"
        and contract.price_per_ton is not None
        and imported.get("unit") == "t"
        and contract.commercial_snapshot.get("unit") == "t"
    ):
        return (contract.price_per_ton * doc.volume).quantize(
            Decimal(".01"), rounding=ROUND_HALF_UP
        )
    if contract.pricing_basis == "TOTAL" and doc.volume == contract.contracted_volume:
        return contract.freight_value
    # A contract split by PROA into one CT-e per vehicle prorates its freight.
    return expected_piece_freight(contract, doc)


def evaluate(db, invoice, documents):
    checks = []
    expected_values = []

    def check(rule, passed, description, cte=None, expected=None, actual=None):
        checks.append(
            dict(
                rule=rule,
                passed=bool(passed),
                blocking=not bool(passed),
                description=description,
                cte_id=cte.id if cte else None,
                expected_value=expected,
                actual_value=actual,
            )
        )

    total = sum((d.freight_value for d in documents), Decimal("0.00"))
    check(
        "DOCUMENT_SUM",
        bool(documents) and total == invoice.total_value,
        "Soma dos CT-es e valor da fatura.",
        expected=total,
        actual=invoice.total_value,
    )
    keys = [d.access_key for d in documents if d.access_key]
    check("DUPLICATE", len(keys) == len(set(keys)), "Chaves de acesso sem duplicidade.")
    for doc in documents:
        contract = db.get(Contract, doc.contract_id)
        check(
            "DOCUMENT_STATUS",
            doc.status == "REGISTERED",
            "Documento não cancelado ou substituído.",
            doc,
        )
        links = db.scalars(
            select(InvoiceCte.invoice_id).where(InvoiceCte.cte_id == doc.id)
        ).all()
        check(
            "BILLING_LINK",
            links == [invoice.id],
            "Associação única à cobrança auditada.",
            doc,
        )
        check(
            "CONTRACT",
            contract is not None
            and contract.status in {"ACTIVE", "COMPLETED", "EXPIRED"},
            "Contrato operacional existente e não cancelado.",
            doc,
        )
        if not contract:
            expected_values.append(None)
            continue
        check(
            "CARRIER",
            doc.carrier_company_id
            == contract.carrier_company_id
            == invoice.carrier_company_id,
            "Transportadora do documento, contrato e cobrança.",
            doc,
        )
        check(
            "COMPANY",
            doc.shipper_company_id == contract.company_id == invoice.company_id
            and contract.branch_id == invoice.branch_id
            and contract.carrier_branch_id == invoice.carrier_branch_id,
            "Embarcador e filial da operação.",
            doc,
        )
        check(
            "VALIDITY",
            bool(contract.valid_from and contract.valid_until)
            and contract.valid_from <= doc.issue_date <= contract.valid_until,
            "Emissão dentro da vigência contratada.",
            doc,
        )
        imported = doc.imported_data or {}
        check(
            "UNIT",
            bool(imported.get("unit"))
            and imported.get("unit") == contract.commercial_snapshot.get("unit"),
            "Unidade importada compatível com a unidade contratada.",
            doc,
        )
        check(
            "VOLUME",
            0 < doc.volume <= contract.contracted_volume,
            "Volume positivo e dentro do volume contratado.",
            doc,
        )
        route_ok = bool(imported) and all(
            bool(normalized(imported.get(k)))
            and normalized(imported.get(k))
            == normalized(route_reference(contract.commercial_snapshot, k))
            for k in ["origin", "destination"]
        )
        expected_origin = route_reference(contract.commercial_snapshot, "origin")
        expected_destination = route_reference(
            contract.commercial_snapshot, "destination"
        )
        document_label = {
            "DEMONSTRATION_ONLY": "Registro de demonstração",
            "PROA_GENERATED": "CT-e gerado pelo PROA",
        }.get(imported.get("document_classification"), "XML")
        check(
            "ROUTE",
            route_ok,
            f"{document_label}: {imported.get('origin') or 'não informado'} → "
            f"{imported.get('destination') or 'não informado'}. "
            "Contrato: "
            f"{expected_origin or 'não informado'} → "
            f"{expected_destination or 'não informado'}.",
            doc,
        )
        selection = (
            db.get(BidSelection, contract.bid_selection_id)
            if contract.bid_selection_id
            else None
        )
        direct = contract.contracting_method == "DIRECT"
        accepted = (
            contract.commercial_snapshot
            if direct
            else (selection.decision_snapshot if selection else {})
        )
        source_valid = (
            (
                accepted.get("source") == "SHIPPER_RECORDED"
                and accepted.get("recorded_by") == str(contract.created_by)
                and bool(accepted.get("request_id"))
            )
            if direct
            else bool(selection) and selection.reversed_at is None
        )
        check(
            "ACCEPTED_PROPOSAL",
            source_valid
            and same_amount(accepted.get("freight_value"), contract.freight_value)
            and same_amount(accepted.get("volume"), contract.contracted_volume)
            and accepted.get("pricing_basis", "TOTAL") == contract.pricing_basis
            and (
                contract.pricing_basis != "PER_TON"
                or same_amount(accepted.get("price_per_ton"), contract.price_per_ton)
            ),
            "Condições preservam a contratação direta registrada pelo embarcador."
            if direct
            else "Condições contratuais preservam a seleção aceita.",
            doc,
        )
        expected = expected_freight(contract, doc)
        check(
            "PRICING_BASIS",
            expected is not None,
            "Base de cálculo definida. Total parcial ou preço por viagem "
            "exigem regra contratual explícita.",
            doc,
        )
        if expected is not None:
            check(
                "VALUE",
                doc.freight_value == expected,
                "Frete cobrado comparado ao valor contratual.",
                doc,
                expected,
                doc.freight_value,
            )
        expected_values.append(expected)
    expected_total = (
        sum(expected_values, Decimal("0.00"))
        if expected_values and all(v is not None for v in expected_values)
        else None
    )
    return checks, expected_total
