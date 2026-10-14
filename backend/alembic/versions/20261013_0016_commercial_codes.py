"""Persist legacy identifiers and allocate new commercial codes atomically.

Revision ID: 20261013_0016
Revises: 20261009_0015
"""

from alembic import op
import sqlalchemy as sa

revision = "20261013_0016"
down_revision = "20261009_0015"
branch_labels = None
depends_on = None

LEGACY = {
    "demands": ("DEM", 6),
    "bids": ("BID", 6),
    "proposals": ("PROP", 6),
    "issues": ("PEN", 8),
    "audits": ("AUD", 8),
}


def upgrade():
    op.create_table(
        "commercial_sequences",
        sa.Column("prefix", sa.String(8), primary_key=True),
        sa.Column("year", sa.Integer(), primary_key=True),
        sa.Column("value", sa.Integer(), nullable=False),
    )
    for table, (prefix, length) in LEGACY.items():
        op.add_column(table, sa.Column("code", sa.String(40), nullable=True))
        # Materialize the exact previous presentation; UUIDs/FKs never change.
        op.execute(
            sa.text(
                f"UPDATE {table} SET code = '{prefix}-' || EXTRACT(YEAR FROM created_at)::int::text || '-' || upper(left(id::text, {length}))"
            )
        )
        op.alter_column(table, "code", nullable=False)
        op.create_unique_constraint(f"uq_{table}_code", table, ["code"])
        # One-time reservation of numeric legacy codes, never runtime MAX()+1.
        op.execute(
            sa.text(
                f"INSERT INTO commercial_sequences(prefix, year, value) SELECT '{prefix}', split_part(code, '-', 2)::int, MAX(split_part(code, '-', 3)::int) FROM {table} WHERE code ~ '^{prefix}-[0-9]{{4}}-[0-9]{{6}}$' GROUP BY split_part(code, '-', 2)::int"
            )
        )
    op.add_column("companies", sa.Column("code", sa.String(40), nullable=True))
    op.execute(
        "WITH numbered AS (SELECT id, company_type, row_number() OVER(PARTITION BY company_type ORDER BY created_at,id) AS n FROM companies) UPDATE companies c SET code = (CASE WHEN n.company_type='CARRIER' THEN 'TRA' ELSE 'EMP' END) || '-' || lpad(n.n::text,6,'0') FROM numbered n WHERE c.id=n.id"
    )
    op.alter_column("companies", "code", nullable=False)
    op.create_unique_constraint("uq_companies_code", "companies", ["code"])
    op.execute(
        "INSERT INTO commercial_sequences(prefix,year,value) SELECT split_part(code,'-',1),0,MAX(split_part(code,'-',2)::int) FROM companies GROUP BY split_part(code,'-',1)"
    )
    # Preserve contract numbers; new contracts use a new annual sequence.
    op.execute(
        "INSERT INTO commercial_sequences(prefix,year,value) SELECT 'CTR',split_part(contract_number,'-',2)::int,MAX(split_part(contract_number,'-',3)::int) FROM contracts WHERE contract_number ~ '^CTR-[0-9]{4}-[0-9]{6}$' GROUP BY split_part(contract_number,'-',2)::int"
    )
    op.execute("ALTER TABLE commercial_sequences ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE commercial_sequences FROM anon, authenticated")
    op.execute("""CREATE FUNCTION proa_immutable_commercial_code() RETURNS trigger
        LANGUAGE plpgsql AS $$ BEGIN
        IF to_jsonb(NEW)->>TG_ARGV[0] IS DISTINCT FROM to_jsonb(OLD)->>TG_ARGV[0]
        THEN RAISE EXCEPTION 'Commercial code is immutable'; END IF;
        RETURN NEW; END $$""")
    for table, column in [(t, "code") for t in [*LEGACY, "companies"]] + [
        ("contracts", "contract_number"),
        ("invoices", "invoice_number"),
    ]:
        op.execute(
            f"CREATE TRIGGER immutable_commercial_code BEFORE UPDATE ON {table} FOR EACH ROW EXECUTE FUNCTION proa_immutable_commercial_code('{column}')"
        )


def downgrade():
    # Never silently discard identifiers already assigned after this migration.
    count = op.get_bind().scalar(sa.text("SELECT count(*) FROM commercial_sequences"))
    if count:
        raise RuntimeError(
            "Downgrade blocked: preserve issued commercial codes and numbering history."
        )
    for table in [*LEGACY, "companies", "contracts", "invoices"]:
        op.execute(f"DROP TRIGGER immutable_commercial_code ON {table}")
    op.execute("DROP FUNCTION proa_immutable_commercial_code()")
    for table in [*LEGACY, "companies"]:
        op.drop_constraint(f"uq_{table}_code", table, type_="unique")
        op.drop_column(table, "code")
    op.drop_table("commercial_sequences")
