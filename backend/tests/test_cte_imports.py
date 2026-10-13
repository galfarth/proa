# ruff: noqa: F811
from uuid import UUID

from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_ctes import active_contract
from test_quotation import world  # noqa: F401

from app.models.company import Branch, Company


def xml_fixture(
    number="1", date="2026-10-13", issuer="12345678000195", taker="98765432000198"
):
    base = "42" + "2610" + issuer + "57" + "001" + number.zfill(9) + "1" + "12345678"
    value = 11 - sum(int(n) * (2 + i % 8) for i, n in enumerate(reversed(base))) % 11
    key = base + str(0 if value >= 10 else value)
    return f"""<cteProc xmlns="http://www.portalfiscal.inf.br/cte" versao="4.00">
<CTe>
<infCte Id="CTe{key}" versao="4.00">
<ide>
<mod>57
</mod>
<tpCTe>0
</tpCTe>
<nCT>{number}
</nCT>
<serie>1
</serie>
<dhEmi>{date}T10:00:00-03:00
</dhEmi>
<xMunIni>São Francisco do Sul
</xMunIni>
<UFIni>SC
</UFIni>
<xMunFim>Campo Verde
</xMunFim>
<UFFim>MT
</UFFim>
<toma3>
<toma>0
</toma>
</toma3>
</ide>
<emit>
<CNPJ>{issuer}
</CNPJ>
</emit>
<rem>
<CNPJ>{taker}
</CNPJ>
</rem>
<vPrest>
<vTPrest>26000.00
</vTPrest>
</vPrest>
<infCteNorm>
<infCarga>
<infQ>
<cUnid>02
</cUnid>
<tpMed>PESO BRUTO
</tpMed>
<qCarga>48.000
</qCarga>
</infQ>
</infCarga>
</infCteNorm>
</infCte>
</CTe>
<protCTe>
<infProt>
<chCTe>{key}
</chCTe>
<cStat>100
</cStat>
</infProt>
</protCTe>
</cteProc>"""


def setup_tax_ids(world):
    with Session(world["engine"]) as db:
        for role, value in [
            ("carrier", "12345678000195"),
            ("shipper", "98765432000198"),
        ]:
            db.get(Company, UUID(world[role]["company_id"])).tax_id = value
            db.get(Branch, UUID(world[role]["branch_id"])).tax_id = value
        db.commit()


def import_document(world, contract, number="1"):
    setup_tax_ids(world)
    payload = dict(
        company_id=world["carrier"]["company_id"],
        branch_id=world["carrier"]["branch_id"],
        files=[
            dict(
                filename=f"{number}.xml",
                xml=xml_fixture(number, contract["valid_from"]),
            )
        ],
    )
    c = world["client"]
    h = world["carrier"]["headers"]
    response = c.post("/api/v1/cte-imports", headers=h, json=payload)
    assert response.status_code == 200, response.text
    row = response.json()[0]
    assert row["status"] == "IMPORTED", row
    result = c.post(
        "/api/v1/cte-imports/" + row["id"] + "/associate",
        headers=h,
        json={"contract_id": contract["id"]},
    )
    assert result.status_code == 200, result.text
    return c.get("/api/v1/ctes/" + result.json()["cte_id"], headers=h).json()


def test_import_batch_validation_idempotence_and_scope(world):
    contract = active_contract(world)
    setup_tax_ids(world)
    c = world["client"]
    h = world["carrier"]["headers"]
    payload = dict(
        company_id=world["carrier"]["company_id"],
        branch_id=world["carrier"]["branch_id"],
        files=[
            dict(filename="valid.xml", xml=xml_fixture(date=contract["valid_from"])),
            dict(filename="bad.xml", xml="<!DOCTYPE bad><bad/>"),
        ],
    )
    assert (
        c.post(
            "/api/v1/cte-imports", headers=world["shipper"]["headers"], json=payload
        ).status_code
        == 403
    )
    assert (
        c.post(
            "/api/v1/cte-imports",
            headers=world["other_carrier"]["headers"],
            json=payload,
        ).status_code
        == 403
    )
    rows = c.post("/api/v1/cte-imports", headers=h, json=payload).json()
    assert [r["status"] for r in rows] == ["IMPORTED", "REJECTED"]
    assert (
        c.post("/api/v1/cte-imports", headers=h, json=payload).json()[0]["id"]
        == rows[0]["id"]
    )
    path = "/api/v1/cte-imports/" + rows[0]["id"] + "/associate"
    assert (
        c.post(
            path,
            headers=world["other_carrier"]["headers"],
            json={"contract_id": contract["id"]},
        ).status_code
        == 404
    )
    result = c.post(path, headers=h, json={"contract_id": contract["id"]})
    assert result.status_code == 200, result.text
    assert result.json()["status"] == "IMPORTED"
    assert (
        c.post(path, headers=h, json={"contract_id": contract["id"]}).json()["cte_id"]
        == result.json()["cte_id"]
    )
    assert (
        c.get("/api/v1/ctes", headers=world["shipper"]["headers"]).json()["total"] == 1
    )


def test_wrong_issuer_and_invalid_protocol_are_rejected(world):
    setup_tax_ids(world)
    c = world["client"]
    h = world["carrier"]["headers"]
    payload = dict(
        company_id=world["carrier"]["company_id"],
        branch_id=world["carrier"]["branch_id"],
        files=[
            dict(filename="wrong.xml", xml=xml_fixture(issuer="11111111000191")),
            dict(
                filename="protocol.xml",
                xml=xml_fixture().replace("<cStat>100", "<cStat>101"),
            ),
        ],
    )
    rows = c.post("/api/v1/cte-imports", headers=h, json=payload).json()
    assert all(r["status"] == "REJECTED" for r in rows)


def test_email_unconfigured_and_profile_boundary(world):
    from unittest.mock import patch

    from app.core.config import Settings

    payload = dict(
        company_id=world["carrier"]["company_id"],
        branch_id=world["carrier"]["branch_id"],
    )
    with patch(
        "app.importing.cte_email.get_settings", return_value=Settings(_env_file=None)
    ):
        assert (
            world["client"]
            .post(
                "/api/v1/cte-imports/sync-email",
                headers=world["carrier"]["headers"],
                json=payload,
            )
            .status_code
            == 503
        )
        assert (
            world["client"]
            .post(
                "/api/v1/cte-imports/sync-email",
                headers=world["shipper"]["headers"],
                json=payload,
            )
            .status_code
            == 403
        )


def test_ambiguous_and_missing_contract_stay_pending(world):
    first = active_contract(world)
    second = active_contract(world)
    setup_tax_ids(world)
    c, h = world["client"], world["carrier"]["headers"]

    def ingest(number):
        return c.post(
            "/api/v1/cte-imports",
            headers=h,
            json={
                "company_id": world["carrier"]["company_id"],
                "branch_id": world["carrier"]["branch_id"],
                "files": [
                    {
                        "filename": number + ".xml",
                        "xml": xml_fixture(number, first["valid_from"]),
                    }
                ],
            },
        ).json()[0]

    ambiguous = ingest("8801")
    assert ambiguous["status"] == "PENDING_ASSOCIATION"
    assert ambiguous["cte_id"] is None
    from app.models.contract import Contract

    with Session(world["engine"]) as db:
        for identifier in [first["id"], second["id"]]:
            db.get(Contract, UUID(identifier)).status = "CANCELLED"
        db.commit()
    missing = ingest("8802")
    assert missing["status"] == "PENDING_ASSOCIATION"
    assert missing["cte_id"] is None
