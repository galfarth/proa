# ruff: noqa: E501
"""Expose customers' delivery addresses as demand destinations.

Revision ID: 20261203_0037
Revises: 20261203_0036

Demands choose origin and destination among Locations, while customers live in
business_partners/partner_addresses, so registered customers never appeared as
a destination. Locations gain ``partner_address_id``; every active DELIVERY
address of an active CUSTOMER partner gets a CUSTOMER location (the API keeps it
in sync from now on). A manual CUSTOMER location with the customer's exact name
is linked instead of duplicated.
"""

import sqlalchemy as sa
from alembic import op

from app.models.commercial_code import allocate_catalog_code

revision = "20261203_0037"
down_revision = "20261203_0036"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "locations",
        sa.Column("partner_address_id", sa.Uuid(), nullable=True),
    )
    op.create_foreign_key(
        "fk_locations_partner_address",
        "locations",
        "partner_addresses",
        ["partner_address_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_unique_constraint(
        "uq_locations_partner_address", "locations", ["partner_address_id"]
    )
    db = op.get_bind()
    addresses = db.execute(
        sa.text(
            "SELECT a.id, a.company_id, a.name, a.city, a.state, a.country, a.street, "
            "a.number, a.complement, a.district, a.postal_code, a.latitude, "
            "a.longitude, a.contact_name, p.name AS partner_name, p.tax_id "
            "FROM partner_addresses a JOIN business_partners p ON p.id = a.partner_id "
            "WHERE a.is_active AND p.is_active AND a.address_type = 'DELIVERY' "
            "AND CAST(p.roles AS TEXT) LIKE '%\"CUSTOMER\"%' "
            "ORDER BY a.company_id, a.name"
        )
    ).mappings()
    for address in addresses.all():
        manual = db.execute(
            sa.text(
                "SELECT id FROM locations WHERE company_id = :company "
                "AND location_type = 'CUSTOMER' AND partner_address_id IS NULL "
                "AND lower(name) = lower(:name) ORDER BY code LIMIT 1"
            ),
            {"company": address["company_id"], "name": address["partner_name"]},
        ).scalar()
        if manual is not None:
            db.execute(
                sa.text("UPDATE locations SET partner_address_id = :a WHERE id = :id"),
                {"a": address["id"], "id": manual},
            )
            continue
        # Any member of the company stands as creator of the migrated record.
        creator = db.execute(
            sa.text(
                "SELECT created_by FROM locations WHERE company_id = :company "
                "UNION ALL SELECT user_profile_id FROM company_memberships WHERE company_id = :company "
                "LIMIT 1"
            ),
            {"company": address["company_id"]},
        ).scalar()
        if creator is None:
            continue
        db.execute(
            sa.text(
                "INSERT INTO locations (id, code, name, is_active, company_id, created_by, "
                "location_type, tax_id, city, state, country, street, number, complement, "
                "district, postal_code, latitude, longitude, contact_name, partner_address_id, "
                "created_at, updated_at) VALUES (gen_random_uuid(), :code, :name, true, "
                ":company, :creator, 'CUSTOMER', :tax_id, :city, :state, :country, :street, "
                ":number, :complement, :district, :postal_code, :latitude, :longitude, "
                ":contact_name, :address, now(), now())"
            ),
            {
                "code": allocate_catalog_code(db, "LOC", str(address["company_id"])),
                "name": address["name"][:160],
                "company": address["company_id"],
                "creator": creator,
                "tax_id": address["tax_id"],
                "city": address["city"],
                "state": address["state"],
                "country": address["country"] or "BR",
                "street": address["street"],
                "number": address["number"],
                "complement": address["complement"],
                "district": address["district"],
                "postal_code": address["postal_code"],
                "latitude": address["latitude"],
                "longitude": address["longitude"],
                "contact_name": address["contact_name"] or None,
                "address": address["id"],
            },
        )


def downgrade() -> None:
    op.drop_constraint("uq_locations_partner_address", "locations", type_="unique")
    op.drop_constraint("fk_locations_partner_address", "locations", type_="foreignkey")
    op.drop_column("locations", "partner_address_id")
