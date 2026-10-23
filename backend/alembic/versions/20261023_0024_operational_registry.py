"""Operational partners, recipients, addresses and warehouses.

Revision ID: 20261023_0024
Revises: 20261023_0023
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261023_0024"
down_revision: str | Sequence[str] | None = "20261023_0023"
branch_labels = None
depends_on = None


def _base_columns():
    return [
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column(
            "is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.PrimaryKeyConstraint("id"),
    ]


def upgrade():
    op.create_table(
        "business_partners",
        *_base_columns(),
        sa.Column("legal_name", sa.String(200), nullable=False, server_default=""),
        sa.Column("trade_name", sa.String(160), nullable=False, server_default=""),
        sa.Column("tax_id", sa.String(20)),
        sa.Column("roles", sa.JSON(), nullable=False),
        sa.Column(
            "identity_status", sa.String(10), nullable=False, server_default="PENDING"
        ),
        sa.Column("source_note", sa.Text(), nullable=False, server_default=""),
        sa.CheckConstraint(
            "identity_status IN ('PENDING','CONFIRMED')",
            name="ck_partner_identity_status",
        ),
        sa.UniqueConstraint("id", "company_id", name="uq_business_partner_company"),
        sa.UniqueConstraint("company_id", "code", name="uq_business_partner_code"),
        sa.UniqueConstraint("company_id", "name", name="uq_business_partner_name"),
    )
    op.create_table(
        "recipients",
        *_base_columns(),
        sa.Column("partner_id", sa.Uuid(), nullable=False),
        sa.Column(
            "classification", sa.String(10), nullable=False, server_default="PENDING"
        ),
        sa.Column("contact_phone", sa.String(30), nullable=False, server_default=""),
        sa.Column("contact_email", sa.String(320), nullable=False, server_default=""),
        sa.ForeignKeyConstraint(
            ["partner_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "classification IN ('PENDING','DELIVERY','LEGAL')",
            name="ck_recipient_classification",
        ),
        sa.UniqueConstraint("id", "company_id", name="uq_recipient_company"),
        sa.UniqueConstraint("company_id", "code", name="uq_recipient_code"),
    )
    op.create_table(
        "partner_addresses",
        *_base_columns(),
        sa.Column("partner_id", sa.Uuid(), nullable=False),
        sa.Column("recipient_id", sa.Uuid()),
        sa.Column(
            "address_type", sa.String(20), nullable=False, server_default="DELIVERY"
        ),
        sa.Column("postal_code", sa.String(20), nullable=False, server_default=""),
        sa.Column("street", sa.String(200), nullable=False, server_default=""),
        sa.Column("number", sa.String(30), nullable=False, server_default=""),
        sa.Column("complement", sa.String(120), nullable=False, server_default=""),
        sa.Column("district", sa.String(120), nullable=False, server_default=""),
        sa.Column("city", sa.String(120), nullable=False),
        sa.Column("state", sa.String(2), nullable=False),
        sa.Column("country", sa.String(2), nullable=False, server_default="BR"),
        sa.Column("ibge_code", sa.String(7)),
        sa.Column("latitude", sa.Numeric(9, 6)),
        sa.Column("longitude", sa.Numeric(9, 6)),
        sa.Column("contact_name", sa.String(160), nullable=False, server_default=""),
        sa.Column("contact_phone", sa.String(30), nullable=False, server_default=""),
        sa.Column("delivery_notes", sa.Text(), nullable=False, server_default=""),
        sa.ForeignKeyConstraint(
            ["partner_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["recipient_id", "company_id"],
            ["recipients.id", "recipients.company_id"],
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint("id", "company_id", name="uq_partner_address_company"),
        sa.UniqueConstraint("company_id", "code", name="uq_partner_address_code"),
    )
    op.create_table(
        "warehouses",
        *_base_columns(),
        sa.Column("operational_identifier", sa.String(20), nullable=False),
        sa.Column("operator_partner_id", sa.Uuid()),
        sa.Column("city", sa.String(120), nullable=False),
        sa.Column("state", sa.String(2), nullable=False),
        sa.Column("postal_code", sa.String(20), nullable=False, server_default=""),
        sa.Column("street", sa.String(200), nullable=False, server_default=""),
        sa.Column("number", sa.String(30), nullable=False, server_default=""),
        sa.Column("complement", sa.String(120), nullable=False, server_default=""),
        sa.Column("district", sa.String(120), nullable=False, server_default=""),
        sa.Column("latitude", sa.Numeric(9, 6)),
        sa.Column("longitude", sa.Numeric(9, 6)),
        sa.Column("working_hours", sa.Text(), nullable=False, server_default=""),
        sa.Column("scheduling_rules", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "operational_restrictions", sa.Text(), nullable=False, server_default=""
        ),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.ForeignKeyConstraint(["operator_partner_id"], ["business_partners.id"]),
        sa.UniqueConstraint("id", "company_id", name="uq_warehouse_company"),
        sa.UniqueConstraint("company_id", "code", name="uq_warehouse_code"),
        sa.UniqueConstraint(
            "company_id",
            "operational_identifier",
            name="uq_warehouse_operational_identifier",
        ),
    )
    op.create_table(
        "warehouse_suppliers",
        sa.Column("warehouse_id", sa.Uuid(), nullable=False),
        sa.Column("supplier_id", sa.Uuid(), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(
            ["warehouse_id", "company_id"],
            ["warehouses.id", "warehouses.company_id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["supplier_id", "company_id"],
            ["business_partners.id", "business_partners.company_id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("warehouse_id", "supplier_id"),
    )


def downgrade():
    op.drop_table("warehouse_suppliers")
    op.drop_table("warehouses")
    op.drop_table("partner_addresses")
    op.drop_table("recipients")
    op.drop_table("business_partners")
