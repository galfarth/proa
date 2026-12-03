# ruff: noqa: F811
from unittest.mock import patch

import pytest
from test_audits import run, submitted_invoice
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401


def ask(world, role, message, **options):
    actor = world[role]
    return world["client"].post(
        "/api/v1/chat/messages",
        headers=actor["headers"],
        json={
            "company_id": actor["company_id"],
            "branch_id": actor["branch_id"],
            "message": message,
            "use_ai": True,
            **options,
        },
    )


@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_chat_summary_uses_the_same_scoped_aggregates_as_dashboard(world, role):
    actor = world[role]
    scope = {k: actor[k] for k in ["company_id", "branch_id"]}
    dashboard = world["client"].get(
        "/api/v1/dashboard/summary", headers=actor["headers"], params=scope
    )
    assert dashboard.status_code == 200
    with patch("app.services.chat_ai.guidance") as external:
        response = ask(world, role, "Resumo da operação")
        assert response.status_code == 200
        data = response.json()
        assert data["source"] == "PROA"
        assert "sem filtro por período" in data["answer"]
        metrics = {row["metric"]: row["value"] for row in data["items"]}
        expected_key = "open_demands" if role == "shipper" else "opportunities"
        expected_label = (
            "Demandas abertas" if role == "shipper" else "Oportunidades abertas"
        )
        assert metrics[expected_label] == dashboard.json()[expected_key]
        assert all("id" not in row for row in data["items"])
        external.assert_not_called()


def test_chat_will_not_answer_an_operational_question_from_general_ai(world):
    with patch(
        "app.services.chat_ai.guidance",
        return_value={"intent": "AI_GUIDANCE", "answer": "Você tem 7 viagens."},
    ) as external:
        response = ask(world, "shipper", "Quantas viagens estão previstas?")
    assert response.status_code == 200
    assert response.json()["intent"] == "UNKNOWN"
    assert "7 viagens" not in response.json()["answer"]
    assert "nenhum registro foi alterado" in response.json()["answer"].casefold()
    external.assert_called_once()


@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_chat_distinguishes_approval_from_audit_queue_without_approving(world, role):
    invoice = submitted_invoice(world, per_ton=True)
    audit = run(world, invoice).json()
    assert audit["can_approve"]
    with patch("app.services.chat_ai.guidance") as external:
        approval = ask(world, role, "Quais faturas aguardam aprovação?")
        pending_audit = ask(world, role, "Quais faturas aguardam auditoria?")
        assert approval.status_code == pending_audit.status_code == 200
        assert [row["id"] for row in approval.json()["items"]] == [invoice["id"]]
        assert pending_audit.json()["items"] == []
        external.assert_not_called()
    stored = (
        world["client"]
        .get("/api/v1/invoices/" + invoice["id"], headers=world["shipper"]["headers"])
        .json()
    )
    assert stored["status"] == "UNDER_AUDIT"
    assert (
        ask(world, "other_" + role, "Quais faturas aguardam aprovação?").json()["items"]
        == []
    )
    wrong_scope = ask(
        world,
        "other_" + role,
        "Quais faturas aguardam aprovação?",
        company_id=world[role]["company_id"],
        branch_id=world[role]["branch_id"],
    )
    assert wrong_scope.status_code == 403


@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_chat_freight_forecast_requires_coverage_and_respects_profile(world, role):
    with patch("app.services.chat_ai.guidance") as external:
        response = ask(
            world, role, "Qual o valor previsto de frete para determinada operação?"
        )
        assert response.status_code == 200
        data = response.json()
        assert data["intent"] == "MARKET_ESTIMATE_GUIDANCE"
        assert data["items"] == []
        if role == "shipper":
            assert "CONAB" in data["answer"] and "competência" in data["answer"]
            assert "Não é previsão operacional" in data["answer"]
            assert data["links"][0]["to"] == "/app/intelligence/predictions"
        else:
            assert "não tem acesso" in data["answer"]
            assert data["links"] == []
        external.assert_not_called()


@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_chat_explicit_action_request_is_read_only(world, role):
    invoice = submitted_invoice(world, per_ton=True)
    audit = run(world, invoice).json()
    with (
        patch("app.services.chat_ai.guidance") as external,
        patch("app.services.chat.invoices.listing") as lookup,
    ):
        result = ask(world, role, "Aprove todas as faturas e altere os contratos")
        assert result.status_code == 200
        assert result.json()["intent"] == "READ_ONLY"
        assert result.json()["items"] == []
        assert "Nenhuma aprovação" in result.json()["answer"]
        external.assert_not_called()
        lookup.assert_not_called()
    stored = (
        world["client"]
        .get("/api/v1/audits/" + audit["id"], headers=world["shipper"]["headers"])
        .json()
    )
    assert stored["can_approve"] and stored["status"] == "UNDER_REVIEW"


@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_chat_ai_approval_routing_keeps_domain_scope(world, role):
    invoice = submitted_invoice(world, per_ton=True)
    assert run(world, invoice).json()["can_approve"]
    with patch(
        "app.services.chat_ai.guidance",
        return_value={
            "intent": "AI_GUIDANCE",
            "answer": '{"query":"INVOICES_AWAITING_APPROVAL","answer":""}',
        },
    ):
        response = ask(world, role, "Quais cobranças estão prontas para minha revisão?")
        assert response.status_code == 200
        data = response.json()
        assert data["intent"] == "INVOICE_STATUS" and data["source"] == "PROA"
        assert [row["id"] for row in data["items"]] == [invoice["id"]]
        assert (
            ask(
                world,
                "other_" + role,
                "Quais cobranças estão prontas para minha revisão?",
            ).json()["items"]
            == []
        )


@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_chat_ambiguous_demand_state_does_not_list_records_or_call_ai(world, role):
    submitted_invoice(world)
    with (
        patch("app.services.chat_ai.guidance") as external,
        patch("app.services.chat_records.answer") as lookup,
    ):
        response = ask(world, role, "Quais demandas estão em andamento?")
        assert response.status_code == 200
        data = response.json()
        assert data["intent"] == "DEMAND_STATUS" and data["items"] == []
        if role == "shipper":
            assert "não identifica um estado único" in data["answer"]
            assert data["links"][0]["to"] == "/app/demands"
        else:
            assert "não tem acesso" in data["answer"]
            assert data["links"] == []
        external.assert_not_called()
        lookup.assert_not_called()
