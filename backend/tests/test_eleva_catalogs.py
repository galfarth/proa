# ruff: noqa: E501, F811
from decimal import Decimal
from uuid import UUID

from sqlalchemy.orm import Session
from test_auth import app_db, identity  # noqa: F401
from test_master_data import create
from test_quotation import demand_payload, world  # noqa: F401

from app.models.master_data import ProductPackaging, Unit
from app.services.packaging_conversion import calculate_package_quantity
from scripts.seed_eleva_operational_catalogs import PACKAGINGS, PRODUCTS


def test_eleva_seed_defines_exactly_36_unique_compatibilities():
    assert len(PRODUCTS) == len(set(PRODUCTS)) == 9
    packaging_names = [row[0] for row in PACKAGINGS]
    assert len(packaging_names) == len(set(packaging_names)) == 4
    assert (
        len(
            {
                (product, packaging)
                for product in PRODUCTS
                for packaging in packaging_names
            }
        )
        == 36
    )
    ibc = next(row for row in PACKAGINGS if row[0] == "IBC")
    assert ibc[1:] == (
        "UNITIZED",
        None,
        "UN",
        "VOLUME",
        Decimal("1000"),
        "L",
    )


def test_exact_packaging_conversions_and_blocked_modes():
    assert calculate_package_quantity(Decimal("40"), "TON", Decimal("1000")) == 40
    assert calculate_package_quantity(Decimal("1"), "TON", Decimal("50")) == 20
    assert calculate_package_quantity(Decimal("1000"), "KG", Decimal("50")) == 20
    assert calculate_package_quantity(Decimal("20"), "SC", Decimal("50"), "SC") == 20
    assert calculate_package_quantity(Decimal("1.025"), "TON", Decimal("50")) is None
    assert calculate_package_quantity(Decimal("10"), "TON", None) is None
    assert (
        calculate_package_quantity(
            Decimal("2000"),
            "L",
            None,
            "UN",
            measurement_dimension="VOLUME",
            nominal_capacity=Decimal("1000"),
            capacity_unit_symbol="L",
        )
        == 2
    )
    assert (
        calculate_package_quantity(
            Decimal("1"),
            "TON",
            None,
            "UN",
            measurement_dimension="VOLUME",
            nominal_capacity=Decimal("1000"),
            capacity_unit_symbol="L",
        )
        is None
    )
    assert (
        calculate_package_quantity(
            Decimal("1"),
            "TON",
            None,
            "UN",
            measurement_dimension="VOLUME",
            nominal_capacity=Decimal("1000"),
            capacity_unit_symbol="L",
            density_kg_per_l=Decimal("1.25"),
        )
        is None
    )


def test_ibc_requires_density_only_for_mass_volume_conversion(world):
    c, headers = world["client"], world["shipper"]["headers"]
    with Session(world["engine"]) as db:
        liter = Unit(
            code="UNI-LITRO",
            name="Litro",
            symbol="L",
            measurement_dimension="VOLUME",
            decimal_precision=3,
        )
        db.add(liter)
        db.commit()
        liter_id = str(liter.id)
    ibc = create(
        world,
        "packagings",
        {
            "name": "IBC",
            "packaging_kind": "UNITIZED",
            "measurement_dimension": "VOLUME",
            "nominal_capacity": "1000",
            "capacity_unit_symbol": "L",
            "count_unit_symbol": "UN",
        },
    )
    product = create(
        world,
        "products",
        {
            "name": "CLORETO",
            "default_unit_id": liter_id,
            "compatible_packaging_ids": [ibc.json()["id"]],
        },
    )
    volume_payload = demand_payload(world) | {
        "product_id": product.json()["id"],
        "packaging_id": ibc.json()["id"],
        "unit_id": liter_id,
        "volume": "2000",
    }
    saved = c.post("/api/v1/demands", headers=headers, json=volume_payload)
    assert saved.status_code == 201, saved.text
    assert saved.json()["unit"] == "l"
    assert saved.json()["package_quantity"] == "2.000"

    mass_payload = volume_payload | {
        "unit_id": world["unit_id"],
        "volume": "2",
    }
    blocked = c.post("/api/v1/demands", headers=headers, json=mass_payload)
    assert blocked.status_code == 422
    assert "densidade validada" in blocked.text


def test_product_packaging_compatibility_and_calculated_quantity(world):
    c, headers = world["client"], world["shipper"]["headers"]
    company_id = world["shipper"]["company_id"]
    bag = create(
        world,
        "packagings",
        {
            "name": "BIG BAG 1000KG",
            "packaging_kind": "UNITIZED",
            "nominal_weight_kg": "1000",
            "count_unit_symbol": "UN",
        },
    )
    bulk = create(
        world,
        "packagings",
        {"name": "GRANEL", "packaging_kind": "BULK"},
    )
    incompatible = create(
        world,
        "packagings",
        {"name": "IBC", "packaging_kind": "UNKNOWN", "count_unit_symbol": "UN"},
    )
    assert bag.status_code == bulk.status_code == incompatible.status_code == 201
    inconsistent = create(
        world,
        "products",
        {
            "name": "PRODUTO INCONSISTENTE",
            "default_unit_id": world["unit_id"],
            "default_packaging_id": bag.json()["id"],
            "compatible_packaging_ids": [],
        },
    )
    # The suggested packaging follows the compatible list instead of failing.
    assert inconsistent.status_code == 201, inconsistent.text
    assert inconsistent.json()["default_packaging_id"] is None
    product = create(
        world,
        "products",
        {
            "name": "UREIA NPRO MAX",
            "default_unit_id": world["unit_id"],
            "compatible_packaging_ids": [bag.json()["id"], bulk.json()["id"]],
        },
    )
    assert product.status_code == 201, product.text
    compatible = c.get(
        f"/api/v1/products/{product.json()['id']}/packagings",
        headers=headers,
        params={"company_id": company_id},
    )
    assert [row["name"] for row in compatible.json()] == ["BIG BAG 1000KG", "GRANEL"]

    payload = demand_payload(world) | {
        "product_id": product.json()["id"],
        "packaging_id": bag.json()["id"],
        "volume": "40",
    }
    saved = c.post("/api/v1/demands", headers=headers, json=payload)
    assert saved.status_code == 201, saved.text
    assert saved.json()["package_quantity"] == "40.000"

    rejected = c.post(
        "/api/v1/demands",
        headers=headers,
        json=payload | {"packaging_id": incompatible.json()["id"]},
    )
    assert rejected.status_code == 422
    assert "compatível" in rejected.text

    with Session(world["engine"]) as db:
        assert (
            db.query(ProductPackaging)
            .filter(ProductPackaging.product_id == UUID(product.json()["id"]))
            .count()
            == 2
        )


def test_non_integral_package_quantity_is_rejected(world):
    bag = create(
        world,
        "packagings",
        {
            "name": "SACARIA 50KG",
            "packaging_kind": "UNITIZED",
            "nominal_weight_kg": "50",
            "count_unit_symbol": "SC",
        },
    )
    product = create(
        world,
        "products",
        {
            "name": "UREIA SIMPLES",
            "default_unit_id": world["unit_id"],
            "compatible_packaging_ids": [bag.json()["id"]],
        },
    )
    response = world["client"].post(
        "/api/v1/demands",
        headers=world["shipper"]["headers"],
        json=demand_payload(world)
        | {
            "product_id": product.json()["id"],
            "packaging_id": bag.json()["id"],
            "volume": "1.025",
        },
    )
    assert response.status_code == 422
    assert "número inteiro" in response.text


def test_operational_registry_codes_scope_and_incomplete_addresses(world):
    c, headers = world["client"], world["shipper"]["headers"]
    company_id = world["shipper"]["company_id"]
    partner = c.post(
        "/api/v1/operational/partners",
        headers=headers,
        json={
            "company_id": company_id,
            "name": "COOPERCITRUS",
            "roles": ["CUSTOMER"],
            "identity_status": "PENDING",
            "source_note": "Relação oficial inicial Eleva Química",
        },
    )
    assert partner.status_code == 201, partner.text
    assert partner.json()["code"] == "PAR-000001"
    assert partner.json()["tax_id"] is None

    operational_contact = c.post(
        "/api/v1/operational/recipients",
        headers=headers,
        json={
            "company_id": company_id,
            "partner_id": partner.json()["id"],
            "name": "CONTATO FICTÍCIO PROA",
            "classification": "OPERATIONAL",
            "contact_phone": "",
            "contact_email": "",
        },
    )
    assert operational_contact.status_code == 201, operational_contact.text
    assert operational_contact.json()["classification"] == "OPERATIONAL"

    recipient = c.post(
        "/api/v1/operational/recipients",
        headers=headers,
        json={
            "company_id": company_id,
            "partner_id": partner.json()["id"],
            "name": "DANILO RESENDE FERREIRA",
            "classification": "PENDING",
        },
    )
    assert recipient.status_code == 201, recipient.text
    address = c.post(
        "/api/v1/operational/addresses",
        headers=headers,
        json={
            "company_id": company_id,
            "partner_id": partner.json()["id"],
            "recipient_id": recipient.json()["id"],
            "address_type": "DELIVERY",
            "location_name": "Destino Silvânia",
            "city": "SILVÂNIA",
            "state": "GO",
            "country": "BR",
        },
    )
    assert address.status_code == 201, address.text
    assert address.json()["is_incomplete"] is True
    assert address.json()["street"] == ""
    listed_recipients = c.get(
        "/api/v1/operational/recipients",
        headers=headers,
        params={"company_id": company_id, "partner_id": partner.json()["id"]},
    )
    listed_addresses = c.get(
        "/api/v1/operational/addresses",
        headers=headers,
        params={"company_id": company_id, "partner_id": partner.json()["id"]},
    )
    assert {row["id"] for row in listed_recipients.json()} == {
        recipient.json()["id"],
        operational_contact.json()["id"],
    }
    assert [row["id"] for row in listed_addresses.json()] == [address.json()["id"]]
    assert (
        c.get(
            "/api/v1/operational/partners",
            headers=world["other_shipper"]["headers"],
            params={"company_id": company_id},
        ).status_code
        == 403
    )


def test_warehouse_supplier_links_are_company_scoped(world):
    c, h = world["client"], world["shipper"]["headers"]
    company_id = world["shipper"]["company_id"]
    supplier = c.post(
        "/api/v1/operational/partners",
        headers=h,
        json={
            "company_id": company_id,
            "name": "ADM",
            "roles": ["SUPPLIER"],
            "identity_status": "PENDING",
            "source_note": "Relação oficial inicial Eleva Química",
        },
    ).json()
    warehouse = c.post(
        "/api/v1/operational/warehouses",
        headers=h,
        json={
            "company_id": company_id,
            "name": "COPAS",
            "operational_identifier": "ROO",
            "city": "RONDONÓPOLIS",
            "state": "MT",
            "scheduling_rules": "Agendamento até 12h; referência de 11h para MT quando aplicável. Regra informativa pendente de confirmação.",
            "supplier_ids": [supplier["id"]],
        },
    )
    assert warehouse.status_code == 201, warehouse.text
    assert warehouse.json()["code"] == "ARM-000001"
    assert warehouse.json()["supplier_ids"] == [supplier["id"]]


def test_operational_registry_can_update_without_changing_scope_or_code(world):
    c, h = world["client"], world["shipper"]["headers"]
    company_id = world["shipper"]["company_id"]
    partner = c.post(
        "/api/v1/operational/partners",
        headers=h,
        json={
            "company_id": company_id,
            "name": "CLIENTE PARA EDICAO",
            "roles": ["CUSTOMER"],
        },
    ).json()
    updated = c.patch(
        f"/api/v1/operational/partners/{partner['id']}",
        headers=h,
        json={"trade_name": "Cliente editado", "is_active": False},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["code"] == partner["code"]
    assert updated.json()["company_id"] == company_id
    assert updated.json()["trade_name"] == "Cliente editado"
    assert updated.json()["is_active"] is False

    forbidden = c.patch(
        f"/api/v1/operational/partners/{partner['id']}",
        headers=world["other_shipper"]["headers"],
        json={"name": "INVASAO"},
    )
    assert forbidden.status_code == 403

    duplicate_tax_id = c.post(
        "/api/v1/operational/partners",
        headers=h,
        json={
            "company_id": company_id,
            "name": "PARCEIRO COM CNPJ",
            "tax_id": "12345678000199",
            "roles": ["CUSTOMER"],
        },
    )
    assert duplicate_tax_id.status_code == 201
    rejected = c.post(
        "/api/v1/operational/partners",
        headers=h,
        json={
            "company_id": company_id,
            "name": "OUTRO PARCEIRO MESMO CNPJ",
            "tax_id": "12345678000199",
            "roles": ["SUPPLIER"],
        },
    )
    assert rejected.status_code == 409


def test_warehouse_rejects_operator_from_another_company(world):
    c, h = world["client"], world["shipper"]["headers"]
    foreign_partner = c.post(
        "/api/v1/operational/partners",
        headers=world["other_shipper"]["headers"],
        json={
            "company_id": world["other_shipper"]["company_id"],
            "name": "OPERADOR EXTERNO",
            "roles": ["SUPPLIER"],
        },
    ).json()
    response = c.post(
        "/api/v1/operational/warehouses",
        headers=h,
        json={
            "company_id": world["shipper"]["company_id"],
            "name": "ARMAZEM ISOLADO",
            "operational_identifier": "ISO",
            "operator_partner_id": foreign_partner["id"],
            "city": "RONDONOPOLIS",
            "state": "MT",
        },
    )
    assert response.status_code == 422
    assert "Parceiro" in response.text


def test_product_density_status_follows_the_informed_density(world):
    c, headers = world["client"], world["shipper"]["headers"]
    missing_source = create(
        world, "products", {"name": "UAN LIQUIDO", "density_kg_per_l": "1.32"}
    )
    assert missing_source.status_code == 422
    assert "fonte da densidade" in missing_source.text
    product = create(
        world,
        "products",
        {
            "name": "UAN LIQUIDO",
            "density_kg_per_l": "1.32",
            "density_source": "Ficha técnica do fabricante",
            "density_status": "PENDING",
        },
    )
    assert product.status_code == 201, product.text
    assert product.json()["density_status"] == "CONFIRMED"
    cleared = c.patch(
        f"/api/v1/products/{product.json()['id']}",
        headers=headers,
        json={
            "density_kg_per_l": None,
            "density_source": "",
            "density_status": "PENDING",
        },
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["density_status"] == "PENDING"
    plain = create(world, "products", {"name": "UREIA"})
    assert plain.json()["density_status"] == "PENDING"


def test_warehouse_records_an_optional_valid_cnpj(world):
    c, h = world["client"], world["shipper"]["headers"]
    base = {
        "company_id": world["shipper"]["company_id"],
        "operational_identifier": "RIO",
        "city": "RIO VERDE",
        "state": "GO",
    }
    url = "/api/v1/operational/warehouses"
    invalid = c.post(
        url, headers=h, json=base | {"name": "A", "tax_id": "11222333000100"}
    )
    assert invalid.status_code == 422
    saved = c.post(
        url, headers=h, json=base | {"name": "COMIGO", "tax_id": "11.222.333/0001-81"}
    )
    assert saved.status_code == 201, saved.text
    assert saved.json()["tax_id"] == "11222333000181"
    plain = c.post(
        url, headers=h, json=base | {"name": "SEM", "operational_identifier": "SEM"}
    )
    assert plain.status_code == 201, plain.text
    assert plain.json()["tax_id"] == ""


def test_customer_delivery_address_becomes_a_demand_destination(world):
    c, headers = world["client"], world["shipper"]["headers"]
    company_id = world["shipper"]["company_id"]
    partner = c.post(
        "/api/v1/operational/partners",
        headers=headers,
        json={
            "company_id": company_id,
            "name": "AGRICOLA ANDREIS",
            "roles": ["CUSTOMER"],
        },
    ).json()

    def destinations():
        rows = c.get(
            "/api/v1/locations",
            headers=headers,
            params={"company_id": company_id, "q": "ANDREIS", "page_size": 50},
        ).json()
        rows = rows["items"] if isinstance(rows, dict) else rows
        return {row["name"]: row for row in rows}

    address = c.post(
        "/api/v1/operational/addresses",
        headers=headers,
        json={
            "company_id": company_id,
            "partner_id": partner["id"],
            "address_type": "DELIVERY",
            "location_name": "AGRICOLA ANDREIS - CORBELIA/PR",
            "city": "CORBÉLIA",
            "state": "PR",
            "country": "BR",
        },
    )
    assert address.status_code == 201, address.text
    location = destinations()["AGRICOLA ANDREIS - CORBELIA/PR"]
    assert location["location_type"] == "CUSTOMER"
    assert location["is_active"] is True
    assert (location["city"], location["state"]) == ("CORBÉLIA", "PR")

    c.patch(
        f"/api/v1/operational/addresses/{address.json()['id']}",
        headers=headers,
        json={"city": "CASCAVEL"},
    )
    assert destinations()["AGRICOLA ANDREIS - CORBELIA/PR"]["city"] == "CASCAVEL"

    def kind(value):
        params = {"company_id": company_id, "location_kind": value, "active": True}
        rows = c.get("/api/v1/locations", headers=headers, params=params).json()
        return {row["name"] for row in rows["items"]}

    name = "AGRICOLA ANDREIS - CORBELIA/PR"
    assert name in kind("CUSTOMER") and name not in kind("SUPPLIER")
    # A supplier's address is a place too, found under its own kind.
    c.patch(
        f"/api/v1/operational/partners/{partner['id']}",
        headers=headers,
        json={"roles": ["SUPPLIER"]},
    )
    assert name in kind("SUPPLIER")
    assert name not in kind("CUSTOMER") | kind("OTHER")

    warehouse = {
        "company_id": company_id,
        "name": "COPAS",
        "operational_identifier": "COPAS",
        "city": "RONDONÓPOLIS",
        "state": "MT",
    }
    created = c.post("/api/v1/operational/warehouses", headers=headers, json=warehouse)
    assert created.status_code == 201, created.text
    assert "COPAS" in kind("WAREHOUSE")

    # Without those roles it leaves the list, keeping the record.
    c.patch(
        f"/api/v1/operational/partners/{partner['id']}",
        headers=headers,
        json={"roles": ["BILL_TO"]},
    )
    assert destinations()["AGRICOLA ANDREIS - CORBELIA/PR"]["is_active"] is False

    billing = c.post(
        "/api/v1/operational/addresses",
        headers=headers,
        json={
            "company_id": company_id,
            "partner_id": partner["id"],
            "address_type": "BILLING",
            "location_name": "ANDREIS COBRANCA",
            "city": "CORBÉLIA",
            "state": "PR",
            "country": "BR",
        },
    )
    assert billing.status_code == 201
    assert "ANDREIS COBRANCA" not in destinations()
