"""Validate and enrich confirmed Eleva customers from public CNPJ data."""

from __future__ import annotations

import argparse
import json
import unicodedata
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.models.commercial_code import allocate_catalog_code
from app.models.operational_registry import BusinessPartner, PartnerAddress

SOURCE_URL = "https://open.cnpja.com/office/{cnpj}"
MATCHES = {
    "CAJURI COMERCIO E REPRESENTACOES LTDA": ("20277638000181", "ERVÁLIA", "MG"),
    "AGRICOLA ANDREIS": ("02507962000167", "CORBÉLIA", "PR"),
    "GARANTIA AGRONEGOCIOS": ("17843074000192", "FORMIGA", "MG"),
    "FERTILIZANTES NPK": ("46618804000150", "AVARÉ", "SP"),
    "TRES TENTOS AGROINDUSTRIAL S/A": ("94813102008740", "RIO VERDE", "GO"),
    "SYNAGRO": ("04294897009200", "GOIATUBA", "GO"),
    "FERTILIZANTES SOMAFERTIL": ("21599072000177", "APARECIDA DE GOIÂNIA", "GO"),
    "CALTEC QUIMICA INDUSTRIAL S/A.": ("03713592000187", "ITAPERUÇU", "PR"),
    "IDEAL COMERCIO DE UREIA (BONARDI)": ("60755571000168", "CURITIBA", "PR"),
    "PMG COMERCIAL": ("08332796000272", "PIMENTA", "MG"),
    "CAPEBE - COOP. AGRO PECUARIA DE BOA ESPERANCA LTDA": (
        "18780254000135",
        "BOA ESPERANÇA",
        "MG",
    ),
    "MULTITECNICA - FERTILIZANTES, INGREDIENTES E ADITIVOS": (
        "71013916000124",
        "SETE LAGOAS",
        "MG",
    ),
    "USINA ALTO ALEGRE SANTO INACIO": ("48295562001884", "SANTO INÁCIO", "PR"),
    "MICROSOLO INDUSTRIAL LTDA": ("26840997000181", "SETE LAGOAS", "MG"),
    "MINASUL - COOP. AGROIND. DE VARGINHA LTDA": ("25863341000111", "VARGINHA", "MG"),
    "AGRO AMAZONIA": ("13563680001175", "CANARANA", "MT"),
    "DIPAGRO": ("06338993003884", "CAMPO VERDE", "MT"),
}
UNRESOLVED = {
    "COPLACANA": (
        "Destinos informados não coincidem com estabelecimento fiscal confirmado."
    ),
    "COAGRIL": (
        "CNPJ raiz localizado em Unaí/MG, sem filial confirmada em "
        "Bonfinópolis de Minas."
    ),
    "COOPERCITRUS": (
        "Não foi encontrada filial confiável nos destinos operacionais informados."
    ),
}


def normalized(value: str) -> str:
    value = unicodedata.normalize("NFKD", value.upper())
    return "".join(char for char in value if not unicodedata.combining(char)).strip()


def fetch(cnpj: str) -> dict:
    source = SOURCE_URL.format(cnpj=cnpj)
    request = Request(source, headers={"User-Agent": "PROA-TCC/1.0"})
    try:
        with urlopen(request, timeout=20) as response:
            data = json.load(response)
        data["_source"] = source
        return data
    except HTTPError:
        source = f"https://publica.cnpj.ws/cnpj/{cnpj}"
        request = Request(source, headers={"User-Agent": "PROA-TCC/1.0"})
        try:
            with urlopen(request, timeout=20) as response:
                raw = json.load(response)
        except HTTPError:
            source = f"https://minhareceita.org/{cnpj}"
            request = Request(source, headers={"User-Agent": "PROA-TCC/1.0"})
            with urlopen(request, timeout=20) as response:
                raw = json.load(response)
            return {
                "_source": source,
                "updated": raw.get("data_situacao_cadastral"),
                "taxId": raw.get("cnpj"),
                "alias": raw.get("nome_fantasia"),
                "head": normalized(
                    raw.get("descricao_identificador_matriz_filial") or ""
                )
                == "MATRIZ",
                "company": {"name": raw.get("razao_social") or ""},
                "status": {"text": raw.get("descricao_situacao_cadastral") or ""},
                "address": {
                    "municipality": raw.get("codigo_municipio_ibge"),
                    "street": " ".join(
                        filter(
                            None,
                            [
                                raw.get("descricao_tipo_de_logradouro"),
                                raw.get("logradouro"),
                            ],
                        )
                    ),
                    "number": raw.get("numero"),
                    "district": raw.get("bairro"),
                    "city": raw.get("municipio"),
                    "state": raw.get("uf"),
                    "details": raw.get("complemento"),
                    "zip": raw.get("cep"),
                },
            }
        office = raw.get("estabelecimento") or {}
        city = office.get("cidade") or {}
        state = office.get("estado") or {}
        return {
            "_source": source,
            "updated": raw.get("atualizado_em"),
            "taxId": office.get("cnpj"),
            "alias": office.get("nome_fantasia"),
            "head": normalized(office.get("tipo") or "") == "MATRIZ",
            "company": {"name": raw.get("razao_social") or ""},
            "status": {"text": office.get("situacao_cadastral") or ""},
            "address": {
                "municipality": city.get("ibge_id"),
                "street": office.get("logradouro"),
                "number": office.get("numero"),
                "district": office.get("bairro"),
                "city": city.get("nome"),
                "state": state.get("sigla"),
                "details": office.get("complemento"),
                "zip": office.get("cep"),
            },
        }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--company-id", required=True, type=UUID)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    checked_at = datetime.now(UTC).isoformat()
    report = {
        "checked_at": checked_at,
        "source": "CNPJÁ, CNPJ.ws e Minha Receita / dados públicos RFB",
        "confirmed": [],
        "pending": [
            {"name": name, "reason": reason} for name, reason in UNRESOLVED.items()
        ],
        "errors": [],
    }

    with Session(get_engine()) as db:
        for partner_name, (cnpj, expected_city, expected_state) in MATCHES.items():
            partner = db.scalar(
                select(BusinessPartner).where(
                    BusinessPartner.company_id == args.company_id,
                    func.lower(BusinessPartner.name) == partner_name.lower(),
                )
            )
            if not partner:
                report["errors"].append(
                    {"name": partner_name, "reason": "Cliente não encontrado."}
                )
                continue
            try:
                data = fetch(cnpj)
            except Exception as exc:
                report["errors"].append(
                    {"name": partner_name, "reason": type(exc).__name__}
                )
                continue
            address = data.get("address") or {}
            status = (data.get("status") or {}).get("text", "")
            company_name = (data.get("company") or {}).get("name", "")
            city_matches = normalized(address.get("city", "")) == normalized(
                expected_city
            )
            state_matches = address.get("state") == expected_state
            if (
                data.get("taxId") != cnpj
                or normalized(status) != "ATIVA"
                or not city_matches
                or not state_matches
            ):
                report["pending"].append(
                    {
                        "name": partner_name,
                        "cnpj": cnpj,
                        "reason": (
                            "CNPJ, situação ou município/UF não confirmou "
                            "a correspondência."
                        ),
                    }
                )
                continue

            source = data["_source"]
            entry = {
                "name": partner_name,
                "legal_name": company_name,
                "trade_name": data.get("alias") or "",
                "cnpj": cnpj,
                "status": status.upper(),
                "head_or_branch": "MATRIZ" if data.get("head") else "FILIAL",
                "address": {
                    "street": address.get("street") or "",
                    "number": address.get("number") or "",
                    "complement": address.get("details") or "",
                    "district": address.get("district") or "",
                    "postal_code": address.get("zip") or "",
                    "city": address.get("city") or "",
                    "state": address.get("state") or "",
                    "ibge_code": str(address.get("municipality") or ""),
                },
                "source": source,
            }
            report["confirmed"].append(entry)
            if not args.apply:
                continue
            partner.legal_name = company_name
            partner.trade_name = data.get("alias") or ""
            partner.tax_id = cnpj
            partner.identity_status = "CONFIRMED"
            partner.source_note = (
                f"CNPJ ativo validado em {checked_at}; fonte {source}. "
                "Endereço fiscal separado dos destinos operacionais."
            )
            billing_name = f"Endereço fiscal - {cnpj}"
            billing = db.scalar(
                select(PartnerAddress).where(
                    PartnerAddress.company_id == args.company_id,
                    PartnerAddress.partner_id == partner.id,
                    PartnerAddress.name == billing_name,
                )
            )
            if not billing:
                billing = PartnerAddress(
                    company_id=args.company_id,
                    partner_id=partner.id,
                    code=allocate_catalog_code(
                        db.connection(), "END", str(args.company_id)
                    ),
                    name=billing_name,
                    address_type="BILLING",
                    city=address.get("city") or "",
                    state=address.get("state") or "",
                    country="BR",
                )
                db.add(billing)
            billing.postal_code = address.get("zip") or ""
            billing.street = address.get("street") or ""
            billing.number = address.get("number") or ""
            billing.complement = address.get("details") or ""
            billing.district = address.get("district") or ""
            billing.ibge_code = str(address.get("municipality") or "") or None
            billing.delivery_notes = (
                f"Endereço fiscal público consultado em {checked_at}; "
                "não presumir como endereço de entrega. "
                f"Fonte: {source}"
            )
        if args.apply:
            db.commit()
        else:
            db.rollback()

    payload = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload, encoding="utf-8")
    print(payload)


if __name__ == "__main__":
    main()
