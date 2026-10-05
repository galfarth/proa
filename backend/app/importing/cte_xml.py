"""Bounded CT-e 4.00 parsing. No SEFAZ calls or signature certification."""

import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from xml.etree import ElementTree as ET


def parse_cte(xml: str) -> dict:
    if len(xml.encode("utf-8")) > 2_000_000 or re.search(
        r"<!\s*(DOCTYPE|ENTITY)", xml, re.I
    ):
        raise ValueError("XML excede o limite ou contém declaração não permitida.")
    try:
        root = ET.fromstring(xml)
    except ET.ParseError as exc:
        raise ValueError("XML inválido.") from exc
    ns = "{http://www.portalfiscal.inf.br/cte}"
    info = root.find(".//" + ns + "infCte")
    if info is None or info.get("versao") != "4.00":
        raise ValueError("Envie XML de CT-e versão 4.00.")

    def read(path, required=True):
        value = info.findtext("/".join(ns + p for p in path.split("/")), "").strip()
        if required and not value:
            raise ValueError(f"Campo obrigatório ausente: {path}.")
        return value

    key = info.get("Id", "").removeprefix("CTe")
    if not re.fullmatch(r"\d{44}", key):
        raise ValueError("Chave de CT-e inválida.")
    total = sum(int(n) * (2 + i % 8) for i, n in enumerate(reversed(key[:-1])))
    digit = 11 - total % 11
    if int(key[-1]) != (0 if digit >= 10 else digit):
        raise ValueError("Dígito verificador da chave inválido.")
    if read("ide/mod") != "57" or read("ide/tpCTe") not in {"0", "3"}:
        raise ValueError("Tipo de CT-e não suportado para cobrança nesta entrega.")
    issuer = read("emit/CNPJ")
    if key[6:20] != issuer:
        raise ValueError("Emitente incompatível com a chave.")
    taker = read("ide/toma4/CNPJ", False)
    if not taker:
        role = read("ide/toma3/toma")
        path = {"0": "rem", "1": "exped", "2": "receb", "3": "dest"}.get(role)
        if not path:
            raise ValueError("Tomador não identificado no XML.")
        taker = read(path + "/CNPJ")
    protocol = root.find(".//" + ns + "infProt")
    if (
        protocol is None
        or (protocol.findtext(ns + "cStat") or "").strip() != "100"
        or (protocol.findtext(ns + "chCTe") or "").strip() != key
    ):
        raise ValueError("XML sem protocolo de autorização compatível.")
    quantities = []
    for item in info.findall(".//" + ns + "infQ"):
        unit = (item.findtext(ns + "cUnid") or "").strip()
        if unit in {"01", "02"}:
            try:
                value = Decimal(item.findtext(ns + "qCarga", ""))
                if value.is_finite() and value > 0:
                    quantities.append(value / 1000 if unit == "01" else value)
            except InvalidOperation:
                raise ValueError("Quantidade inválida no XML.") from None
    if not quantities or len(set(quantities)) != 1:
        raise ValueError("Massa ausente ou ambígua no XML; revisão necessária.")
    try:
        freight = Decimal(read("vPrest/vTPrest"))
        issued = datetime.fromisoformat(read("ide/dhEmi")).date()
    except (ValueError, InvalidOperation):
        raise ValueError("Data ou valor inválido no XML.") from None
    if not freight.is_finite() or freight <= 0 or freight.as_tuple().exponent < -2:
        raise ValueError("Valor de frete inválido.")
    return dict(
        access_key=key,
        number=read("ide/nCT"),
        series=read("ide/serie"),
        issue_date=issued.isoformat(),
        freight_value=str(freight),
        volume=str(quantities[0]),
        issuer_tax_id=issuer,
        taker_tax_id=taker,
        origin=read("ide/xMunIni") + "/" + read("ide/UFIni"),
        destination=read("ide/xMunFim") + "/" + read("ide/UFFim"),
        unit="t",
        replaced_key=read("infCteNorm/infCteSub/chCte", False),
    )
