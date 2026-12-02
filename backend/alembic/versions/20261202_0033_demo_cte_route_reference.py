"""Record the contracted municipality on demonstration CT-es.

Revision ID: 20261202_0033
Revises: 20261202_0032

Demonstration CT-es (not fiscal) were seeded with the establishment names of
their own contract ("ANDALI -> COAGRIL"), while the audit compares the route
reference the contract preserved: the municipality when the location has one
("Unai/MG"). Every audit therefore reported a route divergence that does not
exist. Only rows naming exactly their contract's locations change; the
original names stay in the record. Earlier audits remain as history; running
a new analysis reflects the corrected evidence.
"""

from alembic import op

revision = "20261202_0033"
down_revision = "20261202_0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    op.execute(
        """UPDATE ctes c
           SET imported_data = (
               c.imported_data::jsonb || jsonb_build_object(
                   'origin', COALESCE(
                       k.commercial_snapshot->>'origin_municipality',
                       k.commercial_snapshot->>'origin'),
                   'destination', COALESCE(
                       k.commercial_snapshot->>'destination_municipality',
                       k.commercial_snapshot->>'destination'),
                   'origin_name', c.imported_data->>'origin',
                   'destination_name', c.imported_data->>'destination')
           )::json
           FROM contracts k
           WHERE k.id = c.contract_id
             AND c.imported_data->>'document_classification' = 'DEMONSTRATION_ONLY'
             AND c.imported_data->>'origin' = k.commercial_snapshot->>'origin'
             AND c.imported_data->>'destination'
                 = k.commercial_snapshot->>'destination'"""
    )


def downgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    op.execute(
        """UPDATE ctes
           SET imported_data = (
               imported_data::jsonb
               || jsonb_build_object(
                   'origin', imported_data->>'origin_name',
                   'destination', imported_data->>'destination_name')
               - 'origin_name' - 'destination_name'
           )::json
           WHERE imported_data->>'document_classification' = 'DEMONSTRATION_ONLY'
             AND imported_data->>'origin_name' IS NOT NULL"""
    )
