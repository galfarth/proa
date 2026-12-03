"""Keep each customer's delivery address available as a demand destination.

Demands point to a Location. Customers are registered in "Clientes e
fornecedores" with their own addresses, so without this link a customer never
appeared as a destination. Every active DELIVERY address of an active partner
with the CUSTOMER role has one Location of type CUSTOMER linked by
``partner_address_id``; it follows the address and is deactivated, never
deleted, when the address stops qualifying (demands keep their reference).
"""

from sqlalchemy import select

from app.models.commercial_code import allocate_catalog_code
from app.models.master_data import Location
from app.models.operational_registry import BusinessPartner, PartnerAddress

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
        and "CUSTOMER" in (partner.roles or [])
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
    }
    if linked is None:
        linked = Location(
            company_id=address.company_id,
            created_by=created_by,
            location_type="CUSTOMER",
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


def sync_partner(db, partner: BusinessPartner, created_by):
    addresses = db.scalars(
        select(PartnerAddress).where(PartnerAddress.partner_id == partner.id)
    ).all()
    for address in addresses:
        sync_address(db, address, partner, created_by)
