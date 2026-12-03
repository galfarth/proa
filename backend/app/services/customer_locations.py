"""Keep registered partners and warehouses available as places of a demand.

Demands point to a Location. Customers and suppliers are registered in "Clientes
e fornecedores" with their own addresses, and warehouses in "Armazéns", so
without this link they never appeared as origin or destination. Every active
DELIVERY address of an active customer or supplier has one Location linked by
``partner_address_id``; it follows the address and is deactivated, never
deleted, when the address stops qualifying (demands keep their reference).
"""

from sqlalchemy import func, select

from app.models.commercial_code import allocate_catalog_code
from app.models.master_data import Location
from app.models.operational_registry import BusinessPartner, PartnerAddress, Warehouse

ADDRESS_FIELDS = [
    "city",
    "state",
    "country",
    "street",
    "number",
    "complement",
    "district",
    "postal_code",
    "latitude",
    "longitude",
]


def qualifies(address: PartnerAddress, partner: BusinessPartner) -> bool:
    return bool(
        address.is_active
        and partner.is_active
        and address.address_type == "DELIVERY"
        and {"CUSTOMER", "SUPPLIER"} & set(partner.roles or [])
    )


def sync_address(db, address: PartnerAddress, partner: BusinessPartner, created_by):
    linked = db.scalar(
        select(Location).where(Location.partner_address_id == address.id)
    )
    if not qualifies(address, partner):
        if linked is not None and linked.is_active:
            linked.is_active = False
        return linked
    values = {key: getattr(address, key) for key in ADDRESS_FIELDS}
    values |= {
        "name": address.name[:160],
        "tax_id": partner.tax_id,
        "contact_name": address.contact_name or None,
        "location_type": "CUSTOMER" if "CUSTOMER" in partner.roles else "OTHER",
    }
    if linked is None:
        linked = Location(
            company_id=address.company_id,
            created_by=created_by,
            partner_address_id=address.id,
            code=allocate_catalog_code(db.connection(), "LOC", str(address.company_id)),
            **values,
        )
        db.add(linked)
    else:
        for key, value in values.items():
            setattr(linked, key, value)
        linked.is_active = True
    return linked


def sync_warehouse(db, warehouse: Warehouse, created_by):
    """A warehouse is the Location with its name and city; demands keep the old one
    when the warehouse moves."""
    linked = db.scalar(
        select(Location)
        .where(
            Location.company_id == warehouse.company_id,
            Location.location_type == "WAREHOUSE",
            func.lower(Location.name) == warehouse.name.lower(),
            func.lower(Location.city) == warehouse.city.lower(),
        )
        .order_by(Location.is_active.desc(), Location.code)
        .limit(1)
    )
    if linked is not None:
        linked.is_active = warehouse.is_active
    elif warehouse.is_active:
        db.add(
            Location(
                company_id=warehouse.company_id,
                created_by=created_by,
                location_type="WAREHOUSE",
                name=warehouse.name[:160],
                tax_id=warehouse.tax_id or None,
                code=allocate_catalog_code(
                    db.connection(), "LOC", str(warehouse.company_id)
                ),
                **{
                    key: getattr(warehouse, key)
                    for key in ADDRESS_FIELDS
                    if key != "country"
                },
            )
        )


def sync_partner(db, partner: BusinessPartner, created_by):
    addresses = db.scalars(
        select(PartnerAddress).where(PartnerAddress.partner_id == partner.id)
    ).all()
    for address in addresses:
        sync_address(db, address, partner, created_by)
