from types import SimpleNamespace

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
