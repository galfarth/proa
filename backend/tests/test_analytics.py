from datetime import UTC, datetime
from decimal import Decimal
from io import BytesIO
from uuid import UUID

from openpyxl import load_workbook
from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_ctes import active_contract
from test_quotation import world  # noqa: F401

from app.models.contract import Contract


def test_analytics_values_scope_period_and_exports(world):  # noqa: F811
    contract = active_contract(world)
    client = world["client"]
    shipper = world["shipper"]
    today = str(datetime.now(UTC).date())
    params = {
        "company_id": shipper["company_id"],
        "branch_id": shipper["branch_id"],
        "date_from": today,
        "date_to": today,
    }
    path = "/api/v1/dashboard/analytics"
    r = client.get(path, headers=shipper["headers"], params=params)
    assert r.status_code == 200, r.text
    data = r.json()
    assert Decimal(data["current"]["contracted_freight"]) == Decimal("51840")
    assert Decimal(data["current"]["contracted_volume_t"]) == Decimal("96")
    assert Decimal(data["current"]["average_per_ton"]) == Decimal("540")
    assert data["previous"]["contracts"] == 0
    assert [r["id"] for r in data["carrier_options"]] == [
        world["carrier"]["company_id"]
    ]
    assert (
        client.get(
            path,
            headers=shipper["headers"],
            params={
                **params,
                "carrier_company_id": world["other_carrier"]["company_id"],
            },
        ).json()["current"]["contracts"]
        == 0
    )
    assert (
        client.get(
            path,
            headers=shipper["headers"],
            params={**params, "contract_status": "CANCELLED"},
        ).json()["current"]["contracts"]
        == 0
    )
    assert (
        client.get(
            path,
            headers=shipper["headers"],
            params={**params, "contract_status": "INVALID"},
        ).status_code
        == 422
    )
    assert (
        client.get(
            path, headers=world["other_shipper"]["headers"], params=params
        ).status_code
        == 403
    )
    assert (
        client.get(
            path + "/export/csv",
            headers=world["other_carrier"]["headers"],
            params=params,
        ).status_code
        == 403
    )
    carrier = world["carrier"]
    carrier_params = {
        **params,
        "company_id": carrier["company_id"],
        "branch_id": carrier["branch_id"],
    }
    assert (
        client.get(path, headers=carrier["headers"], params=carrier_params).json()[
            "current"
        ]["contracts"]
        == 1
    )
    assert (
        client.get(
            path,
            headers=carrier["headers"],
            params={
                **carrier_params,
                "carrier_company_id": world["other_carrier"]["company_id"],
            },
        ).status_code
        == 403
    )
    xlsx = client.get(path + "/export/xlsx", headers=shipper["headers"], params=params)
    assert xlsx.status_code == 200
    sheet = load_workbook(BytesIO(xlsx.content), read_only=True).active
    assert any(row[1] == "contracted_freight" for row in sheet.values)
    assert (
        client.get(
            path,
            headers=shipper["headers"],
            params={**params, "date_from": "2020-01-01"},
        ).status_code
        == 422
    )
    with Session(world["engine"]) as db:
        db.get(Contract, UUID(contract["id"])).status = "CANCELLED"
        db.commit()
    assert (
        Decimal(
            client.get(path, headers=shipper["headers"], params=params).json()[
                "current"
            ]["contracted_freight"]
        )
        == 0
    )


def test_export_neutralizes_spreadsheet_formulas():
    from app.services.analytics_export import export

    data = {
        "period": {"from": "2026-10-01", "to": "2026-10-15"},
        "current": {},
        "previous": {},
        "limitations": [],
        "invoice_details": [
            {"number": "=1+1", "status": "DRAFT", "value": "10", "difference": None}
        ],
    }
    content, _ = export(data, "xlsx")
    cell = load_workbook(BytesIO(content)).active["B3"]
    assert cell.value == "'=1+1"
    assert cell.data_type != "f"
    content, _ = export(data, "csv")
    assert "'=1+1" in content.decode("utf-8-sig")
