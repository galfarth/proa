from types import SimpleNamespace

import pytest

from app.services.audit_explanations import explain


def test_passed_check_never_claims_divergence_and_failed_keeps_guidance():
    audit = SimpleNamespace(evidence={})
    item = SimpleNamespace(
        rule="DOCUMENT_SUM",
        cte_id=None,
        passed=True,
        blocking=False,
        description="Soma conforme",
        actual_value=100,
        expected_value=100,
    )
    passed = explain(audit, item)
    assert passed["title"] == "Total da fatura conforme"
    assert "nenhuma correção" in passed["resolution_guidance"]
    item.passed, item.blocking, item.actual_value = False, True, 180
    failed = explain(audit, item)
    assert failed["title"] == "Total da fatura divergente"
    assert failed["difference"] == "80"
    assert "devolver para correção" in failed["resolution_guidance"]


@pytest.mark.parametrize("demonstration", [True, False])
def test_route_guidance_uses_preserved_classification_not_document_number(
    demonstration,
):
    from copy import deepcopy

    metadata = {"origin": "ANDALI", "destination": "COAGRIL", "unit": "t"}
    if demonstration:
        metadata["document_classification"] = "DEMONSTRATION_ONLY"
        metadata["fiscal_authorization"] = False
    evidence = {
        "documents": [
            {
                "id": "doc",
                "number": "DEMO-1",
                "contract_id": "contract",
                "imported_data": metadata,
            }
        ],
        "contracts": [
            {
                "id": "contract",
                "snapshot": {
                    "origin": "ANDALI",
                    "destination": "COAGRIL",
                    "destination_municipality": "Unaí/MG",
                },
            }
        ],
    }
    before = deepcopy(evidence)
    item = SimpleNamespace(
        rule="ROUTE",
        cte_id="doc",
        passed=False,
        blocking=True,
        description="Rota divergente",
        actual_value=None,
        expected_value=None,
    )
    result = explain(SimpleNamespace(evidence=evidence), item)
    assert result["expected_data"] == "ANDALI → Unaí/MG"
    assert result["actual_data"] == "ANDALI → COAGRIL"
    assert result["difference"] is None
    assert (
        "nome do estabelecimento não comprova seu município"
        in result["resolution_guidance"]
    )
    assert (
        "registro de demonstração" in result["resolution_guidance"]
    ) is demonstration
    if demonstration:
        assert "XML fiscal original correspondente" in result["resolution_guidance"]
    assert evidence == before
