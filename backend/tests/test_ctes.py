# ruff: noqa: F811
from test_auth import app_db, identity  # noqa: F401
from test_contracts import make_contract
from test_quotation import world  # noqa: F401


def active_contract(world):
    row, _ = make_contract(world)
    result = world["client"].post(
        f"/api/v1/contracts/{row['id']}/activate", headers=world["shipper"]["headers"]
    )
    assert result.status_code == 200, result.text
    return result.json()


def cte_payload(contract, **changes):
    return dict(
        contract_id=contract["id"],
        number="DEV-CTE-01",
        issue_date=contract["valid_from"],
        volume="48",
        freight_value="26000",
        **changes,
    )


def test_manual_cte_is_not_shipper_workflow(world):
    contract = active_contract(world)
    for actor in ("shipper", "carrier"):
        assert (
            world["client"]
            .post(
                "/api/v1/ctes",
                headers=world[actor]["headers"],
                json=cte_payload(contract),
            )
            .status_code
            == 403
        )
