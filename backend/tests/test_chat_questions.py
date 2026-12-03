# ruff: noqa: F811
"""Questions people actually type, answered with the numbers they ask for."""

from datetime import date
from unittest.mock import patch

import pytest
from test_auth import app_db, identity  # noqa: F401
from test_listing_sort import operation  # noqa: F401
from test_quotation import world  # noqa: F401

from app.schemas.chat import ChatPlan
from app.services.chat_parser import parse

TODAY = date(2026, 12, 3)  # a Thursday


def days(*parts):
    return tuple(date.fromisoformat(part) for part in parts)


@pytest.mark.parametrize(
    ("message", "expected"),
    [
        (
            "quantos contratos abrimos hoje ?",
            dict(
                entity="CONTRACT",
                operation="COUNT",
                dates=days("2026-12-03", "2026-12-03"),
            ),
        ),
        (
            "Quais faturas vencem semana que vem?",
            dict(
                entity="INVOICE",
                date_field="DUE",
                dates=days("2026-12-07", "2026-12-13"),
            ),
        ),
        (
            "quanto faturamos em novembro?",
            dict(
                entity="INVOICE",
                operation="SUM",
                dates=days("2026-11-01", "2026-11-30"),
            ),
        ),
        (
            "contratos dos últimos 7 dias",
            dict(entity="CONTRACT", dates=days("2026-11-27", "2026-12-03")),
        ),
        ("faturas vencidas", dict(entity="INVOICE", status="OVERDUE")),
        ("faturas em aberto", dict(entity="INVOICE", status="OPEN")),
        ("quais faturas aguardam aprovação?", dict(status="UNDER_AUDIT")),
        ("quais faturas aguardam auditoria?", dict(status="SUBMITTED")),
        (
            "pendências abertas hoje",
            dict(entity="ISSUE", status=None, dates=days("2026-12-03", "2026-12-03")),
        ),
        ("quantas toneladas contratamos?", dict(entity="CONTRACT", measure="VOLUME")),
        ("qual a proposta mais barata?", dict(entity="PROPOSAL", operation="LOWEST")),
        (
            "contratos por transportadora",
            dict(entity="CONTRACT", operation="GROUP", group_by="PARTY"),
        ),
        (
            "qual transportadora tem mais contratos?",
            dict(operation="GROUP", group_by="PARTY"),
        ),
        ("status da FAT-2026-000004", dict(entity="INVOICE", code="FAT-2026-000004")),
        (
            "contratos no mês de outubro",
            dict(dates=days("2026-10-01", "2026-10-31")),
        ),
        (
            "contratos de 01/11 a 15/11",
            dict(dates=days("2026-11-01", "2026-11-15")),
        ),
    ],
)
def test_question_is_understood(message, expected):
    plan = parse(message, TODAY).plan
    if dates := expected.pop("dates", None):
        assert (plan.date_from, plan.date_to) == dates
    for key, value in expected.items():
        assert getattr(plan, key) == value, key


def test_follow_up_continues_the_previous_question():
    first = parse("quantos contratos abrimos hoje?", TODAY).plan
    yesterday = parse("e ontem?", TODAY, first).plan
    assert (yesterday.entity, yesterday.operation) == ("CONTRACT", "COUNT")
    assert yesterday.date_from == yesterday.date_to == date(2026, 12, 2)
    invoices = parse("e as faturas?", TODAY, first).plan
    assert invoices.entity == "INVOICE" and invoices.date_from == TODAY
    assert parse("quais são?", TODAY, first).plan.operation == "LIST"
    assert parse("qual o clima hoje?", TODAY, first) is None
    assert parse("e ontem?", TODAY) is None


def ask(world, role, message, **options):
    actor = world[role]
    response = world["client"].post(
        "/api/v1/chat/messages",
        headers=actor["headers"],
        json={
            **{key: actor[key] for key in ["company_id", "branch_id"]},
            "message": message,
            **options,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_answers_use_the_records_of_the_active_branch(operation):
    today = ask(operation, "shipper", "quantos contratos abrimos hoje?")
    assert today["answer"].startswith("3 contratos criados hoje (")
    assert len(today["items"]) == 3
    assert today["items"][0]["to"].startswith("/app/contracts/")
    follow = ask(operation, "shipper", "e ontem?", context=today["plan"])
    assert follow["answer"].startswith("Nenhum contrato criado ontem (")
    assert follow["items"] == []

    grouped = ask(operation, "shipper", "contratos por transportadora")
    assert [row["value"].split(" ")[0] for row in grouped["items"]] == ["3"]
    highest = ask(operation, "carrier", "qual a fatura mais cara?")
    assert highest["answer"].startswith("O maior valor é R$ ")
    assert ask(operation, "shipper", "quantas toneladas contratamos?")["answer"]

    # The same question never reaches another company's records.
    other = ask(operation, "other_shipper", "quantos contratos abrimos hoje?")
    assert other["answer"].startswith("Nenhum contrato")


def test_ai_plan_is_validated_and_scoped(operation):
    plan = '{"query":"RECORDS","answer":"","plan":%s}'
    valid = plan % '{"entity":"CONTRACT","operation":"COUNT"}'
    question = "Me conta como andam os acordos fechados"
    with patch(
        "app.services.chat_ai.guidance",
        return_value={"intent": "AI_GUIDANCE", "answer": valid},
    ):
        reply = ask(operation, "shipper", question, use_ai=True)
        assert reply["answer"].startswith("3 contratos") and reply["ai_interpreted"]
        other = ask(operation, "other_shipper", question, use_ai=True)
        assert other["answer"].startswith("Nenhum contrato")
    for invalid in ['{"entity":"USERS"}', '{"entity":"CONTRACT","company_id":"x"}']:
        with patch(
            "app.services.chat_ai.guidance",
            return_value={"intent": "AI_GUIDANCE", "answer": plan % invalid},
        ):
            assert ask(operation, "shipper", question, use_ai=True)["items"] == []


def test_names_are_matched_against_the_records_and_never_ignored(operation):
    every = ask(operation, "shipper", "contratos para Campo Verde")
    assert every["answer"].startswith("3 contratos relacionados a Campo Verde")
    unknown = ask(operation, "shipper", "Quantos contratos com a Rodonorte?")
    assert unknown["answer"] == "Não encontrei “Rodonorte” em contratos desta filial."
    assert unknown["items"] == []


@pytest.mark.parametrize("entity", ChatPlan.model_fields["entity"].annotation.__args__)
@pytest.mark.parametrize("role", ["shipper", "carrier"])
def test_every_subject_answers_every_operation(operation, role, entity):
    actor = operation[role]
    for plan in [
        {},
        {"operation": "COUNT", "date_from": "2026-01-01"},
        {"operation": "SUM"},
        {"operation": "SUM", "measure": "VOLUME"},
        {"operation": "AVERAGE"},
        {"operation": "LATEST"},
        {"operation": "HIGHEST"},
        *(
            {"operation": "GROUP", "group_by": key}
            for key in ["PARTY", "STATUS", "ROUTE"]
        ),
        {"date_field": "DUE", "date_from": "2026-01-01", "date_to": "2027-12-31"},
    ]:
        reply = ask(operation, role, "quais são?", context={"entity": entity, **plan})
        assert reply["answer"] and actor
