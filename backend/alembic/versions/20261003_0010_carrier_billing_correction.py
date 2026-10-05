"""Correct carrier billing; preserve applied 0009."""

import sqlalchemy as sa
from alembic import op

revision = "20261003_0010"
down_revision = "20261002_0009"
branch_labels = depends_on = None


def upgrade():
    op.add_column("invoices", sa.Column("carrier_branch_id", sa.Uuid()))
    op.add_column(
        "invoices", sa.Column("notes", sa.Text(), nullable=False, server_default="")
    )
    op.add_column("invoices", sa.Column("submitted_at", sa.DateTime(timezone=True)))
    op.add_column(
        "invoices",
        sa.Column(
            "request_id",
            sa.Uuid(),
            nullable=False,
            server_default=sa.text("gen_random_uuid()"),
        ),
    )
    op.execute("""DO $$ BEGIN IF EXISTS (
      SELECT i.id FROM invoices i LEFT JOIN invoice_ctes ic ON ic.invoice_id=i.id
      LEFT JOIN ctes c ON c.id=ic.cte_id LEFT JOIN contracts k ON k.id=c.contract_id
      GROUP BY i.id HAVING count(DISTINCT k.carrier_branch_id) <> 1
    ) THEN RAISE EXCEPTION 'Legacy invoices need branch review';
    END IF; END $$""")
    op.execute("""UPDATE invoices i SET carrier_branch_id=k.carrier_branch_id
      FROM invoice_ctes ic JOIN ctes c ON c.id=ic.cte_id
      JOIN contracts k ON k.id=c.contract_id
      WHERE ic.invoice_id=i.id""")
    op.alter_column("invoices", "carrier_branch_id", nullable=False)
    op.create_foreign_key(
        "fk_invoice_carrier_branch",
        "invoices",
        "branches",
        ["carrier_branch_id"],
        ["id"],
    )
    op.create_index("ix_invoices_carrier_branch_id", "invoices", ["carrier_branch_id"])
    op.create_unique_constraint("uq_invoice_request_id", "invoices", ["request_id"])
    op.drop_constraint("ck_invoice_status", "invoices", type_="check")
    op.alter_column("invoices", "status", type_=sa.String(24))
    op.execute(
        "UPDATE invoices SET submitted_at=updated_at "
        "WHERE status NOT IN ('DRAFT','CANCELLED')"
    )
    op.execute("UPDATE invoices SET status='UNDER_AUDIT' WHERE status='PENDING_AUDIT'")
    op.execute(
        "UPDATE invoices SET status='APPROVED_FOR_PAYMENT' WHERE status='APPROVED'"
    )
    op.create_check_constraint(
        "ck_invoice_status",
        "invoices",
        "status IN ('DRAFT','SUBMITTED','UNDER_AUDIT','DIVERGENT',"
        "'APPROVED_FOR_PAYMENT','PAID','CANCELLED')",
    )
    op.create_table(
        "invoice_sequences",
        sa.Column("year", sa.Integer(), primary_key=True),
        sa.Column("value", sa.Integer(), nullable=False),
    )
    op.execute("""INSERT INTO invoice_sequences(year,value)
      SELECT split_part(invoice_number,'-',2)::integer,
      max(split_part(invoice_number,'-',3)::integer)
      FROM invoices WHERE invoice_number ~ '^FAT-[0-9]{4}-[0-9]{1,9}$' GROUP BY 1""")
    op.execute("ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON public.invoice_sequences FROM anon, authenticated")


def downgrade():
    raise RuntimeError("Billing history requires an explicit reviewed rollback.")
