"""Evidence-based matching over isolated declarations; no fabricated live data."""

from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_quotation import world  # noqa: F401

from app.models.administration import CompanyDetails
from app.models.company import Company
from app.models.fleet import FleetCapability


def seed(
    context, *, coverage=None, capacity=None, dates=(None, None), test_coverage=None
):
    carrier = context["other_carrier"]
    with Session(context["engine"]) as db:
        details = CompanyDetails(
            company_id=UUID(carrier["company_id"]),
            coverage_states=coverage if coverage is not None else ["SC", "MT"],
            test_coverage_states=test_coverage,
        )
        db.add(details)
        if capacity is not None:
            db.add(
                FleetCapability(
                    company_id=UUID(carrier["company_id"]),
                    vehicle_type_id=UUID(context["vehicle_type_id"]),
                    created_by=carrier["profile_id"],
                    capacity_t=Decimal(capacity),
                    ownership="OWN",
                    is_active=True,
                    available_from=dates[0],
                    available_until=dates[1],
                )
            )
        db.commit()


def search(world, **filters):  # noqa: F811
    return world["client"].get(
        "/api/v1/prospecting",
        headers=world["shipper"]["headers"],
        params={
            **{key: world["shipper"][key] for key in ("company_id", "branch_id")},
            **filters,
        },
    )


def test_combined_coverage_vehicle_capacity_and_dates(world):  # noqa: F811
    seed(world, capacity="37", dates=(date(2026, 11, 1), date(2026, 11, 30)))
    response = search(
        world,
        origin_state="SC",
        destination_state="MT",
        vehicle_type_id=world["vehicle_type_id"],
        capacity_min=30,
        available_on="2026-11-15",
    )
    assert response.status_code == 200, response.text
    row = response.json()["items"][0]
    assert row["declared_capacity"] == "37.000"
    assert row["proposal_count"] == row["contract_count"] == 0
    assert row["geographic_match"] == "DECLARED_STATES"
    assert "DECLARED_CAPACITY" in {item["kind"] for item in row["evidence"]}
    assert search(world, origin_state="GO", capacity_min=30).json()["total"] == 0
    assert search(world, origin_state="SC", capacity_min=40).json()["total"] == 0
    assert (
        search(
            world,
            origin_state="SC",
            available_on="2026-12-01",
            include_unconfirmed=True,
        ).json()["total"]
        == 0
    )


def test_cannot_combine_capacity_of_one_record_with_dates_of_another(world):  # noqa: F811
    seed(world, capacity="37", dates=(date(2026, 11, 1), date(2026, 11, 30)))
    carrier = world["other_carrier"]
    with Session(world["engine"]) as db:
        db.add(
            FleetCapability(
                company_id=UUID(carrier["company_id"]),
                vehicle_type_id=UUID(world["vehicle_type_id"]),
                created_by=carrier["profile_id"],
                ownership="OWN",
                capacity_t=10,
                available_from=date(2026, 12, 1),
                available_until=date(2026, 12, 31),
            )
        )
        db.commit()
    assert (
        search(
            world, capacity_min=30, available_on="2026-12-15", include_unconfirmed=True
        ).json()["total"]
        == 0
    )


def test_unknown_availability_requires_explicit_potential_mode(world):  # noqa: F811
    seed(world, capacity="37")
    filters = dict(
        vehicle_type_id=world["vehicle_type_id"],
        origin_state="SC",
        destination_state="MT",
        capacity_min=30,
        available_on="2026-11-15",
    )
    assert search(world, **filters).json()["total"] == 0
    response = search(world, **filters, include_unconfirmed=True)
    row = response.json()["items"][0]
    assert row["declared_capacity"] == "37.000"
    assert "Disponibilidade na data não confirmada" in row["unconfirmed_criteria"]
    assert "não confirmada" in row["availability_note"]
    assert "available_from" not in row
    assert (
        search(
            world, **{**filters, "capacity_min": 40}, include_unconfirmed=True
        ).json()["total"]
        == 0
    )


def test_product_and_city_are_never_inferred_from_state_coverage(world):  # noqa: F811
    seed(world)
    response = search(
        world,
        origin="Joinville",
        origin_state="SC",
        product_id=world["shipper"]["catalog_ids"]["product_id"],
    )
    assert response.status_code == 200
    row = response.json()["items"][0]
    assert row["unconfirmed_criteria"] == [
        "Produto não confirmado",
        "Atendimento aos municípios não confirmado",
    ]
    assert row["routes"] == []
    assert search(world, origin="Joinville").json()["total"] == 0
    assert search(world, history_only=True).json()["total"] == 0


def test_test_coverage_does_not_become_commercial_evidence(world):  # noqa: F811
    seed(world, coverage=[], test_coverage=["SC", "MT"])
    assert (
        search(world, origin_state="SC", include_unconfirmed=True).json()["total"] == 0
    )
    row = search(world).json()["items"][0]
    assert row["coverage_states"] == []
    assert not row["coverage_is_test"]
    assert row["development_coverage_ignored"]
    directory = (
        world["client"]
        .get(
            "/api/v1/carriers/" + world["other_carrier"]["company_id"],
            headers=world["shipper"]["headers"],
            params={key: world["shipper"][key] for key in ("company_id", "branch_id")},
        )
        .json()
    )
    assert directory["coverage_states"] == []
    assert not directory["coverage_is_test"]
    assert not any(item["kind"] == "DECLARED_COVERAGE" for item in row["evidence"])


def test_search_by_normalized_cnpj_name_and_rntrc(world):  # noqa: F811
    seed(world)
    with Session(world["engine"]) as db:
        company = db.get(Company, UUID(world["other_carrier"]["company_id"]))
        company.trade_name = "Logística Regional"
        company.tax_id = "12.345.678/0001-90"
        company.code = "ANTT-87654321"
        db.commit()
    for query in ("Regional", "12345678000190", "12.345.678/0001-90", "87654321"):
        assert search(world, q=query).json()["total"] == 1
    assert search(world, q="Nonexistent").json()["total"] == 0
    assert search(world, state="XX").status_code == 422
