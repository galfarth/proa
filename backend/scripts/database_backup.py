"""Create and verify a restorable, credential-free PostgreSQL data backup.

The database schema is reconstructed by Alembic at the revision recorded in
the manifest.  Data is stored as one CSV per public table.  This script never
overwrites or deletes database rows.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

from psycopg import sql

from app.db.session import get_engine


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def table_inventory(cursor):
    cursor.execute(
        """
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ORDER BY table_name
        """
    )
    tables = [row[0] for row in cursor.fetchall()]
    cursor.execute(
        """
        SELECT tc.table_name, ccu.table_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_schema = tc.constraint_schema
         AND ccu.constraint_name = tc.constraint_name
        WHERE tc.table_schema = 'public'
          AND tc.constraint_type = 'FOREIGN KEY'
        """
    )
    dependencies = {name: set() for name in tables}
    for child, parent in cursor.fetchall():
        if child != parent and child in dependencies and parent in dependencies:
            dependencies[child].add(parent)
    ordered = []
    pending = set(tables)
    while pending:
        ready = sorted(name for name in pending if not dependencies[name] & pending)
        if not ready:
            ready = sorted(pending)
        ordered.extend(ready)
        pending.difference_update(ready)
    return ordered, {name: sorted(dependencies[name]) for name in tables}


def backup(destination: Path):
    if destination.exists() and any(destination.iterdir()):
        raise SystemExit("O diretório de backup deve estar vazio.")
    destination.mkdir(parents=True, exist_ok=True)
    engine = get_engine()
    manifest = {
        "format": "proa-postgresql-csv-v1",
        "created_at": datetime.now(UTC).isoformat(),
        "schema": "public",
        "alembic_revision": None,
        "tables": [],
    }
    with engine.raw_connection() as connection:
        with connection.cursor() as cursor:
            tables, dependencies = table_inventory(cursor)
            if "alembic_version" in tables:
                cursor.execute("SELECT version_num FROM alembic_version")
                row = cursor.fetchone()
                manifest["alembic_revision"] = row[0] if row else None
            for table in tables:
                cursor.execute(
                    """
                    SELECT column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = %s
                    ORDER BY ordinal_position
                    """,
                    (table,),
                )
                columns = [row[0] for row in cursor.fetchall()]
                target = destination / f"{table}.csv"
                statement = sql.SQL(
                    "COPY {}.{} ({}) TO STDOUT WITH (FORMAT CSV, HEADER TRUE)"
                ).format(
                    sql.Identifier("public"),
                    sql.Identifier(table),
                    sql.SQL(", ").join(map(sql.Identifier, columns)),
                )
                with target.open("wb") as stream, cursor.copy(statement) as copy:
                    for chunk in copy:
                        stream.write(bytes(chunk))
                with target.open("r", encoding="utf-8", newline="") as stream:
                    row_count = max(sum(1 for _ in csv.reader(stream)) - 1, 0)
                manifest["tables"].append(
                    {
                        "name": table,
                        "columns": columns,
                        "row_count": row_count,
                        "sha256": sha256(target),
                        "dependencies": dependencies[table],
                    }
                )
    manifest_path = destination / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    verify(destination)
    return manifest


def verify(source: Path):
    manifest_path = source / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("format") != "proa-postgresql-csv-v1":
        raise SystemExit("Formato de backup desconhecido.")
    checked_rows = 0
    for table in manifest["tables"]:
        path = source / f"{table['name']}.csv"
        if not path.is_file() or sha256(path) != table["sha256"]:
            raise SystemExit(f"Falha de integridade em {table['name']}.")
        with path.open("r", encoding="utf-8", newline="") as stream:
            reader = csv.reader(stream)
            header = next(reader, [])
            rows = sum(1 for _ in reader)
        if header != table["columns"] or rows != table["row_count"]:
            raise SystemExit(f"Schema ou contagem divergente em {table['name']}.")
        checked_rows += rows
    print(
        json.dumps(
            {
                "status": "VALID",
                "tables": len(manifest["tables"]),
                "rows": checked_rows,
                "alembic_revision": manifest.get("alembic_revision"),
            },
            ensure_ascii=False,
        )
    )
    return manifest


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["backup", "verify"])
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    if args.action == "backup":
        backup(args.directory)
    else:
        verify(args.directory)


if __name__ == "__main__":
    main()
