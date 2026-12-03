"""Idempotent Eleva catalog load; never deletes or rewrites references."""
# ruff: noqa: E501

from __future__ import annotations

import argparse
import json
import unicodedata
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.models.commercial_code import allocate_catalog_code
from app.models.company import Company, CompanyMembership
from app.models.master_data import Packaging, Product, ProductPackaging, Unit
from app.models.operational_registry import (
    BusinessPartner,
    PartnerAddress,
    Recipient,
    Warehouse,
    WarehouseSupplier,
)
from app.models.quotation import Demand
from app.models.user_profile import ProfileType, UserProfile

SOURCE = "Carga inicial do PROA para demonstração em 23/10/2026"
PRODUCTS = [
    "UREIA NPRO MAX",
    "VARREDURA",
    "SULFATO COMPACTADO",
    "SULFATO CRISTAL",
    "UREIA SIMPLES",
    "UREIA PRILL",
    "CLORETO",
    "CLORETO BRANCO",
    "SSP 20%",
]
PACKAGINGS = [
    ("BIG BAG 1000KG", "UNITIZED", Decimal("1000"), "UN", "MASS", None, None),
    ("GRANEL", "BULK", None, None, "MASS", None, None),
    ("IBC", "UNITIZED", None, "UN", "VOLUME", Decimal("1000"), "L"),
    ("SACARIA 50KG", "UNITIZED", Decimal("50"), "SC", "MASS", None, None),
]
UNITS = [
    # Canonical symbols of the global catalog (see migration 20261203_0036).
    ("Tonelada", "t", "MASS", 3),
    ("Quilograma", "kg", "MASS", 3),
    ("Unidade", "un", "COUNT", 0),
    ("Saco", "SC", "COUNT", 0),
    ("Litro", "L", "VOLUME", 3),
]
WAREHOUSES = [
    (
        "COPAS",
        "ROO",
        "RONDON\u00d3POLIS",
        "MT",
        "",
        "Agendamento at\u00e9 12h, hor\u00e1rio de Bras\u00edlia. Refer\u00eancia operacional "
        "de 11h para MT, quando aplic\u00e1vel. Informa\u00e7\u00e3o pendente de confirma\u00e7\u00e3o "
        "para bloqueio autom\u00e1tico.",
        ["ADM", "RAIZAMA", "COFCO", "VIA FERTIL"],
    ),
    (
        "ANDALI",
        "RVD",
        "RIO VERDE",
        "GO",
        "Segunda a sexta: 08h \u00e0s 18h. S\u00e1bado: 08h \u00e0s 12h.",
        "Agendamento at\u00e9 12h, hor\u00e1rio de Bras\u00edlia, com anteced\u00eancia m\u00ednima "
        "de quatro horas. Informa\u00e7\u00e3o pendente de confirma\u00e7\u00e3o para bloqueio "
        "autom\u00e1tico.",
        ["COOPERCITRUS", "CEREAL", "FENIX"],
    ),
]
CUSTOMERS = {
    "CAJURI COMERCIO E REPRESENTACOES LTDA": [("ERVALIA", "MG", None)],
    "AGRICOLA ANDREIS": [("CORBELIA", "PR", None)],
    "GARANTIA AGRONEGOCIOS": [("FORMIGA", "MG", "PABLO BERETENS GUIMAR\u00c3ES")],
    "FERTILIZANTES NPK": [("AVARE", "SP", None)],
    "TRES TENTOS AGROINDUSTRIAL S/A": [
        ("RIO VERDE", "GO", None),
        ("SANTA BARBARA DO SUL", "RS", None),
    ],
    "SYNAGRO": [("GOIATUBA", "GO", "BRUNO HENRIQUE MAGI")],
    "COOPERCITRUS": [
        ("SILVANIA", "GO", "DANILO RESENDE FERREIRA"),
        ("RIBEIR\u00c3O BRANCO", "SP", "RICARDO PEREIRA MARQUES"),
    ],
    "FERTILIZANTES SOMAFERTIL": [("APARECIDA DE GOIANIA", "GO", None)],
    "CALTEC QUIMICA INDUSTRIAL S/A.": [("ITAPERU\u00c7U", "PR", None)],
    "IDEAL COMERCIO DE UREIA (BONARDI)": [("CURITIBA", "PR", None)],
    "PMG COMERCIAL": [("PIMENTA", "MG", None)],
    "CAPEBE - COOP. AGRO PECUARIA DE BOA ESPERANCA LTDA": [
        ("BOA ESPERAN\u00c7A", "MG", None)
    ],
    "MULTITECNICA - FERTILIZANTES, INGREDIENTES E ADITIVOS": [
        ("SETE LAGOAS", "MG", None)
    ],
    "USINA ALTO ALEGRE SANTO INACIO": [("SANTO INACIO", "PR", None)],
    "MICROSOLO INDUSTRIAL LTDA": [("SETE LAGOAS", "MG", None)],
    "MINASUL - COOP. AGROIND. DE VARGINHA LTDA": [("VARGINHA", "MG", None)],
    "COPLACANA": [
        ("GOUVEL\u00c2NDIA", "GO", None),
        ("CACHOEIRA ALTA", "GO", None),
        ("S\u00c3O SIM\u00c3O", "GO", None),
    ],
    "COAGRIL": [("BONFIN\u00d3POLIS DE MINAS", "MG", None)],
    "AGRO AMAZONIA": [("CANARANA", "MT", None)],
    "DIPAGRO": [
        ("CAMPO VERDE", "MT", None),
        ("DOM AQUINO", "MT", None),
        ("CHAPADA DOS GUIMAR\u00c3ES", "MT", None),
        ("SANTA RITA DO TRIVELATO", "MT", None),
    ],
}

DEMO_CONTACT_NAME = "CONTATO FICTÍCIO PROA"
DEMO_CONTACT_PHONE = ""
DEMO_CONTACT_NOTE = (
    "Contato operacional de demonstração; responsável pelo recebimento de teste; "
    "contato padrão para simulações. Não usar para envio automático real."
)


def key(value: str) -> str:
    value = unicodedata.normalize("NFKD", value.upper())
    return "".join(c for c in value if not unicodedata.combining(c)).strip()


def municipality_catalog() -> dict[tuple[str, str], tuple[str, str]]:
    path = (
        Path(__file__).resolve().parents[1] / "app/ml/data/raw/ibge_municipalities.json"
    )
    rows = json.loads(path.read_text(encoding="utf-8"))
    result = {}
    for row in rows:
        immediate = row.get("regiao-imediata") or {}
        intermediate = immediate.get("regiao-intermediaria") or {}
        micro = row.get("microrregiao") or {}
        meso = micro.get("mesorregiao") or {}
        state = (intermediate.get("UF") or meso.get("UF") or {}).get("sigla")
        if state:
            result[(key(row["nome"]), state)] = (str(row["id"]), row["nome"])
    if len(result) != 5571:
        raise RuntimeError(
            f"Cat\u00e1logo IBGE inv\u00e1lido: {len(result)} munic\u00edpios."
        )
    return result


def one_by_name(db, model, company_id, name, report):
    rows = db.scalars(
        select(model).where(
            model.company_id == company_id, func.lower(model.name) == name.lower()
        )
    ).all()
    if len(rows) > 1:
        report["conflicts"].append(
            {
                "resource": model.__tablename__,
                "name": name,
                "ids": [str(row.id) for row in rows],
            }
        )
        return None
    return rows[0] if rows else None


def track(report, action, resource, row):
    report[action].append({"resource": resource, "id": str(row.id), "name": row.name})


def allocate(db, prefix, company_id):
    return allocate_catalog_code(db.connection(), prefix, str(company_id))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--company-id", required=True, type=UUID)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = {
        "mode": "APPLY" if args.apply else "DRY_RUN",
        "created": [],
        "updated": [],
        "reused": [],
        "conflicts": [],
        "pending": [],
        "generated_at": datetime.now(UTC).isoformat(),
    }
    municipalities = municipality_catalog()
    with Session(get_engine()) as db:
        company = db.get(Company, args.company_id)
        if not company or company.company_type != "SHIPPER":
            raise SystemExit("Empresa embarcadora inv\u00e1lida.")
        actor = db.scalar(
            select(UserProfile)
            .join(
                CompanyMembership, CompanyMembership.user_profile_id == UserProfile.id
            )
            .where(
                UserProfile.profile_type == ProfileType.SHIPPER,
                UserProfile.is_active.is_(True),
                CompanyMembership.company_id == args.company_id,
                CompanyMembership.is_active.is_(True),
            )
            .limit(1)
        )
        if not actor:
            raise SystemExit(
                "Nenhum usu\u00e1rio embarcador ativo vinculado \u00e0 empresa."
            )

        units = {}
        for name, symbol, dimension, precision in UNITS:
            # Case-insensitive and active only: "TON" vs "t" created duplicates.
            rows = db.scalars(
                select(Unit).where(
                    func.lower(Unit.symbol) == symbol.lower(),
                    Unit.measurement_dimension == dimension,
                    Unit.is_active.is_(True),
                )
            ).all()
            if len(rows) > 1:
                report["conflicts"].append(
                    {
                        "resource": "units",
                        "name": symbol,
                        "ids": [str(row.id) for row in rows],
                    }
                )
                continue
            row = rows[0] if rows else None
            if row:
                units[symbol] = row
                changed = row.name != name
                if changed:
                    row.name = name
                track(report, "updated" if changed else "reused", "units", row)
            else:
                row = Unit(
                    code=allocate_catalog_code(db.connection(), "UNI", "GLOBAL"),
                    name=name,
                    symbol=symbol,
                    measurement_dimension=dimension,
                    decimal_precision=precision,
                )
                db.add(row)
                db.flush()
                units[symbol] = row
                track(report, "created", "units", row)

        packagings = {}
        for (
            name,
            kind,
            weight,
            count_symbol,
            dimension,
            capacity,
            capacity_unit,
        ) in PACKAGINGS:
            row = one_by_name(db, Packaging, args.company_id, name, report)
            if not row:
                row = Packaging(
                    company_id=args.company_id,
                    created_by=actor.id,
                    code=allocate(db, "EMB", args.company_id),
                    name=name,
                    description=SOURCE,
                    packaging_kind=kind,
                    nominal_weight_kg=weight,
                    count_unit_symbol=count_symbol,
                    measurement_dimension=dimension,
                    nominal_capacity=capacity,
                    capacity_unit_symbol=capacity_unit,
                )
                db.add(row)
                db.flush()
                track(report, "created", "packagings", row)
            else:
                expected = (
                    kind,
                    weight,
                    count_symbol,
                    dimension,
                    capacity,
                    capacity_unit,
                )
                current = (
                    row.packaging_kind,
                    row.nominal_weight_kg,
                    row.count_unit_symbol,
                    row.measurement_dimension,
                    row.nominal_capacity,
                    row.capacity_unit_symbol,
                )
                if current != expected:
                    (
                        row.packaging_kind,
                        row.nominal_weight_kg,
                        row.count_unit_symbol,
                        row.measurement_dimension,
                        row.nominal_capacity,
                        row.capacity_unit_symbol,
                    ) = expected
                    track(report, "updated", "packagings", row)
                else:
                    track(report, "reused", "packagings", row)
            packagings[name] = row

        products = {}
        for name in PRODUCTS:
            matching = db.scalars(
                select(Product).where(
                    Product.company_id == args.company_id,
                    func.lower(Product.name) == name.lower(),
                )
            ).all()
            row = None
            if matching:
                reference_counts = {
                    item.id: db.scalar(
                        select(func.count())
                        .select_from(Demand)
                        .where(Demand.product_id == item.id)
                    )
                    or 0
                    for item in matching
                }
                row = max(
                    matching,
                    key=lambda item: (reference_counts[item.id], item.is_active),
                )
                if not row.is_active:
                    row.is_active = True
                    track(report, "updated", "products", row)
                for duplicate in matching:
                    if duplicate.id == row.id:
                        continue
                    if reference_counts[duplicate.id] == 0 and duplicate.is_active:
                        duplicate.is_active = False
                        track(report, "updated", "products", duplicate)
                    elif reference_counts[duplicate.id] > 0:
                        report["conflicts"].append(
                            {
                                "resource": "products",
                                "name": name,
                                "ids": [str(row.id), str(duplicate.id)],
                                "reason": "Ambos os registros possuem histórico; nenhuma referência foi migrada.",
                            }
                        )
            if row:
                track(report, "reused", "products", row)
            else:
                row = Product(
                    company_id=args.company_id,
                    created_by=actor.id,
                    code=allocate(db, "PRD", args.company_id),
                    name=name,
                    description=SOURCE,
                    default_unit_id=units.get("t").id if units.get("t") else None,
                )
                db.add(row)
                db.flush()
                track(report, "created", "products", row)
            products[name] = row

        for product in products.values():
            for packaging in packagings.values():
                existing = db.get(ProductPackaging, (product.id, packaging.id))
                payload = {
                    "resource": "product_packagings",
                    "id": f"{product.id}:{packaging.id}",
                    "name": f"{product.name} / {packaging.name}",
                }
                if existing:
                    report["reused"].append(payload)
                    continue
                db.add(
                    ProductPackaging(
                        product_id=product.id,
                        packaging_id=packaging.id,
                        company_id=args.company_id,
                    )
                )
                report["created"].append(payload)

        partners = {}
        supplier_names = sorted({item for *_, names in WAREHOUSES for item in names})
        for supplier in supplier_names:
            row = one_by_name(db, BusinessPartner, args.company_id, supplier, report)
            if not row:
                row = BusinessPartner(
                    company_id=args.company_id,
                    code=allocate(db, "PAR", args.company_id),
                    name=supplier,
                    roles=["SUPPLIER"],
                    identity_status="PENDING",
                    source_note=SOURCE,
                )
                db.add(row)
                db.flush()
                track(report, "created", "partners", row)
            partners[supplier] = row

        for customer, destinations in CUSTOMERS.items():
            row = one_by_name(db, BusinessPartner, args.company_id, customer, report)
            if not row:
                row = BusinessPartner(
                    company_id=args.company_id,
                    code=allocate(db, "PAR", args.company_id),
                    name=customer,
                    roles=["CUSTOMER"],
                    identity_status="PENDING",
                    source_note=SOURCE,
                )
                db.add(row)
                db.flush()
                track(report, "created", "partners", row)
            elif "CUSTOMER" not in row.roles:
                row.roles = sorted(set(row.roles + ["CUSTOMER"]))
                track(report, "updated", "partners", row)
            partners[customer] = row
            contact = db.scalar(
                select(Recipient).where(
                    Recipient.partner_id == row.id,
                    func.lower(Recipient.name) == DEMO_CONTACT_NAME.lower(),
                    Recipient.classification == "OPERATIONAL",
                )
            )
            if not contact:
                contact = Recipient(
                    company_id=args.company_id,
                    partner_id=row.id,
                    code=allocate(db, "DST", args.company_id),
                    name=DEMO_CONTACT_NAME,
                    classification="OPERATIONAL",
                    contact_phone=DEMO_CONTACT_PHONE,
                    contact_email="",
                )
                db.add(contact)
                db.flush()
                track(report, "created", "recipients", contact)
            else:
                changed = contact.contact_phone != DEMO_CONTACT_PHONE or bool(
                    contact.contact_email
                )
                contact.contact_phone = DEMO_CONTACT_PHONE
                contact.contact_email = ""
                track(report, "updated" if changed else "reused", "recipients", contact)
            for city, state, recipient_name in destinations:
                municipality = municipalities.get((key(city), state))
                address_name = f"{customer} - {city}/{state}"
                if not municipality:
                    report["pending"].append(
                        {
                            "resource": "addresses",
                            "name": address_name,
                            "reason": "Munic\u00edpio n\u00e3o resolvido no IBGE; endere\u00e7o n\u00e3o criado.",
                        }
                    )
                    continue
                recipient = None
                if recipient_name:
                    recipient = db.scalar(
                        select(Recipient).where(
                            Recipient.partner_id == row.id,
                            func.lower(Recipient.name) == recipient_name.lower(),
                        )
                    )
                    if not recipient:
                        recipient = Recipient(
                            company_id=args.company_id,
                            partner_id=row.id,
                            code=allocate(db, "DST", args.company_id),
                            name=recipient_name,
                            classification="PENDING",
                        )
                        db.add(recipient)
                        db.flush()
                address = one_by_name(
                    db, PartnerAddress, args.company_id, address_name, report
                )
                if not address:
                    ibge_code, official_city = municipality
                    address = PartnerAddress(
                        company_id=args.company_id,
                        partner_id=row.id,
                        recipient_id=recipient.id if recipient else None,
                        code=allocate(db, "END", args.company_id),
                        name=address_name,
                        address_type="DELIVERY",
                        city=official_city.upper(),
                        state=state,
                        country="BR",
                        ibge_code=ibge_code,
                        contact_name=DEMO_CONTACT_NAME,
                        contact_phone=DEMO_CONTACT_PHONE,
                        delivery_notes="Endere\u00e7o incompleto: logradouro, n\u00famero e CEP n\u00e3o informados. "
                        + SOURCE
                        + " "
                        + DEMO_CONTACT_NOTE,
                    )
                    db.add(address)
                    db.flush()
                    track(report, "created", "addresses", address)
                elif not address.contact_name and not address.contact_phone:
                    address.contact_name = DEMO_CONTACT_NAME
                    address.contact_phone = DEMO_CONTACT_PHONE
                    address.delivery_notes = (
                        address.delivery_notes + " " + DEMO_CONTACT_NOTE
                    ).strip()
                    track(report, "updated", "addresses", address)

        for name, identifier, city, state, hours, rules, suppliers in WAREHOUSES:
            row = one_by_name(db, Warehouse, args.company_id, name, report)
            if not row:
                row = Warehouse(
                    company_id=args.company_id,
                    code=allocate(db, "ARM", args.company_id),
                    name=name,
                    operational_identifier=identifier,
                    city=city,
                    state=state,
                    working_hours=hours,
                    scheduling_rules=rules,
                    notes=SOURCE,
                )
                row.supplier_links = [
                    WarehouseSupplier(
                        supplier_id=partners[supplier].id, company_id=args.company_id
                    )
                    for supplier in suppliers
                ]
                db.add(row)
                db.flush()
                track(report, "created", "warehouses", row)
            else:
                track(report, "reused", "warehouses", row)

        db.commit() if args.apply else db.rollback()
    output = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.write_text(output, encoding="utf-8")
    print(output)


if __name__ == "__main__":
    main()
