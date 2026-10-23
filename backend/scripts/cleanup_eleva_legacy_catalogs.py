"""Reviewable, idempotent inactivation plan for legacy Eleva records.

The default mode is dry-run.  Do not run with ``--apply`` until the owner has
explicitly approved the plan documented in CADASTROS_ELEVA_AUDITORIA_2026-10-23.md.
No row is deleted and no historical foreign key is rewritten.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.models.company import Company
from app.models.master_data import Location, Packaging, Product
from app.models.user_profile import UserProfile  # noqa: F401

SHIPPER_ID = UUID("3435ca1d-2d45-555e-937f-5a797c9d7f37")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = {"mode": "APPLY" if args.apply else "DRY_RUN", "inactivate": []}
    with Session(get_engine(), autoflush=False) as db:
        scoped = [
            (
                Packaging,
                select(Packaging).where(
                    Packaging.company_id == SHIPPER_ID,
                    Packaging.is_active.is_(True),
                    Packaging.name.in_(
                        [
                            "Teste Embalagem",
                            "Teste Embalagem 2",
                            "BIG BAG 1.000KG",
                            "BIG BAG 500KG",
                        ]
                    ),
                ),
            ),
            (
                Product,
                select(Product).where(
                    Product.company_id == SHIPPER_ID,
                    Product.is_active.is_(True),
                    Product.name == "SULFATO",
                ),
            ),
            (
                Location,
                select(Location).where(
                    Location.company_id == SHIPPER_ID,
                    Location.is_active.is_(True),
                    (
                        Location.code.in_(["DEMO-FINAL-ORIGEM", "DEMO-FINAL-DESTINO"])
                        | (Location.name == "teztet")
                    ),
                ),
            ),
            (
                Company,
                select(Company).where(
                    Company.company_type == "CARRIER",
                    Company.is_active.is_(True),
                    Company.code.like("DEMO-PROSPECT-%"),
                ),
            ),
        ]
        for model, query in scoped:
            for row in db.scalars(query).all():
                report["inactivate"].append(
                    {
                        "resource": model.__tablename__,
                        "id": str(row.id),
                        "code": row.code,
                        "name": getattr(row, "name", None)
                        or getattr(row, "trade_name", ""),
                    }
                )
                row.is_active = False
        if args.apply:
            db.commit()
        else:
            db.rollback()
    output = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.write_text(output, encoding="utf-8")
    print(output)


if __name__ == "__main__":
    main()
