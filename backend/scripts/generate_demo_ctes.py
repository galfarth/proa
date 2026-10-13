"""Academic XML fixtures only: no fiscal issuance and no database writes.

Usage: python -m scripts.generate_demo_ctes CONTRACT_UUID OUTPUT_DIRECTORY
"""

import sys
from decimal import Decimal
from pathlib import Path
from uuid import UUID
from xml.etree.ElementTree import Element, SubElement, tostring

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_engine
from app.importing.cte_xml import parse_cte
from app.models.company import Company
from app.models.contract import Contract
from app.services.contracts import route_reference


def render(contract, issuer, taker, number, value, volume, replaced=""):
    date = contract.valid_from
    base = (
        "42"
        + date.strftime("%y%m")
        + issuer
        + "57999"
        + str(number).zfill(9)
        + "187654321"
    )
    digit = 11 - sum(int(n) * (2 + i % 8) for i, n in enumerate(reversed(base))) % 11
    key = base + str(0 if digit >= 10 else digit)
    root = Element(
        "cteProc", {"xmlns": "http://www.portalfiscal.inf.br/cte", "versao": "4.00"}
    )
    info = SubElement(
        SubElement(root, "CTe"), "infCte", {"Id": "CTe" + key, "versao": "4.00"}
    )

    def add(parent, name, value):
        SubElement(parent, name).text = str(value)

    origin, uf = route_reference(contract.commercial_snapshot, "origin").rsplit("/", 1)
    destination, dest_uf = route_reference(
        contract.commercial_snapshot, "destination"
    ).rsplit("/", 1)
    ide = SubElement(info, "ide")
    values = {
        "mod": "57",
        "tpAmb": "2",
        "tpCTe": "3" if replaced else "0",
        "nCT": number,
        "serie": "999",
        "dhEmi": f"{date}T10:00:00-03:00",
        "xMunIni": origin,
        "UFIni": uf,
        "xMunFim": destination,
        "UFFim": dest_uf,
    }
    for name, value_ in values.items():
        add(ide, name, value_)
    add(SubElement(ide, "toma3"), "toma", "0")
    add(SubElement(info, "emit"), "CNPJ", issuer)
    add(SubElement(info, "rem"), "CNPJ", taker)
    add(SubElement(info, "vPrest"), "vTPrest", value)
    norm = SubElement(info, "infCteNorm")
    quantities = SubElement(SubElement(norm, "infCarga"), "infQ")
    for name, value_ in {
        "cUnid": "02",
        "tpMed": "PESO BRUTO",
        "qCarga": volume,
    }.items():
        add(quantities, name, value_)
    if replaced:
        add(SubElement(norm, "infCteSub"), "chCte", replaced)
    add(
        SubElement(info, "compl"),
        "xObs",
        "DEMONSTRAÇÃO ACADÊMICA — SEM VALIDADE FISCAL",
    )
    protocol = SubElement(SubElement(root, "protCTe"), "infProt")
    add(protocol, "chCTe", key)
    add(protocol, "cStat", "100")
    xml = (
        "<!-- FIXTURE DEMO SANITIZADA; NÃO É DOCUMENTO FISCAL EMITIDO PELO PROA -->\n"
        + tostring(root, encoding="unicode")
    )
    assert parse_cte(xml)["access_key"] == key
    return xml, key


def generate(identifier, output):
    if get_settings().app_env != "development":
        raise RuntimeError("Somente desenvolvimento")
    with Session(get_engine()) as db:
        contract = db.get(Contract, UUID(identifier))
        if not contract or "DEMO FINAL" not in contract.commercial_snapshot.get(
            "notes", ""
        ):
            raise ValueError("Selecione contrato DEMO FINAL")
        if contract.pricing_basis != "PER_TON" or not contract.price_per_ton:
            raise ValueError("Demonstração requer preço por tonelada")
        issuer = db.get(Company, contract.carrier_company_id).tax_id
        taker = db.get(Company, contract.company_id).tax_id
        if not issuer or not taker:
            raise ValueError("Cadastros precisam de CNPJ")
        volume = contract.contracted_volume / 2
        regular = (contract.price_per_ton * volume).quantize(Decimal(".01"))
        output.mkdir(parents=True, exist_ok=True)
        xml, key = render(
            contract, issuer, taker, 9000001, regular + Decimal("80"), volume
        )
        (output / "demo-01-divergente.xml").write_text(xml)
        xml, _ = render(contract, issuer, taker, 9000002, regular, volume)
        (output / "demo-02-regular.xml").write_text(xml)
        xml, _ = render(contract, issuer, taker, 9000003, regular, volume, key)
        (output / "demo-03-substituto.xml").write_text(xml)
        print("Três fixtures XML sanitizadas geradas; nenhuma escrita no banco.")


if __name__ == "__main__":
    generate(sys.argv[1], Path(sys.argv[2]))
