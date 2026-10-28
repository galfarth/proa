"""Close direct Supabase access to operational catalogs and migration metadata.

Revision ID: 20261028_0030
Revises: 20261023_0029

The FastAPI database role remains responsible for authenticated tenant scope.
No application data is changed. A downgrade deliberately keeps protection.
"""

from alembic import op

revision = "20261028_0030"
down_revision = "20261023_0029"
branch_labels = None
depends_on = None

TABLES = (
    "alembic_version",
    "business_partners",
    "partner_addresses",
    "product_packagings",
    "recipients",
    "warehouse_suppliers",
    "warehouses",
)


def upgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"REVOKE ALL ON TABLE public.{table} FROM anon, authenticated")


def downgrade() -> None:
    # Reopening direct access is unsafe and is not needed for application rollback.
    pass
