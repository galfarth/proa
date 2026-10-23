"""Controlled adapter for reviewed ANTTlegis tables, never a generic web scraper."""

import hashlib
import json
from datetime import date, timedelta
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import select, text

from app.models.antt import AnttCoefficient, AnttVersion


class TableRows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell = [], [], None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        if tag in ("td", "th"):
            self.cell = ""

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join(self.cell.split()))
            self.cell = None
        if tag == "tr":
            self.rows.append(self.row)


def digest(data):
    return hashlib.sha256(
        json.dumps(
            data, sort_keys=True, ensure_ascii=False, separators=(",", ":")
        ).encode()
    ).hexdigest()


def extract_22(document):
    parser = TableRows()
    parser.feed(document.decode("latin-1"))
    groups, current, axes, pending = [], None, None, None
    offset = 0
    for raw_row in parser.rows:
        header = next(
            (i for i, cell in enumerate(raw_row) if "Tipo de carga" in cell), None
        )
        if header is not None:
            offset = header
        row = raw_row[offset:]
        if header is not None:
            current = []
            groups.append(current)
            axes = None
        elif (
            len(row) >= 8
            and row[:3] == ["", "", ""]
            and all(v.isdigit() for v in row[3:])
        ):
            axes = [int(v) for v in row[3:]]
        elif len(row) >= 4 and "(CCD)" in row[1]:
            if current is None or axes is None or len(row[3:]) != len(axes):
                raise ValueError(
                    "Formato oficial inesperado; revisão manual necessária."
                )
            pending = row
        elif len(row) >= 4 and "(CC)" in row[1]:
            if pending is None or len(row) != len(pending):
                raise ValueError("Par CCD/CC incompleto.")
            for axle, ccd, cc in zip(axes, pending[3:], row[3:], strict=True):
                if not ccd and not cc:
                    continue
                if not ccd or not cc:
                    raise ValueError("Coeficiente parcial.")
                current.append(
                    dict(
                        cargo_type=pending[0],
                        axle_count=axle,
                        CCD=str(Decimal(ccd.replace(".", "").replace(",", "."))),
                        CC=str(Decimal(cc.replace(".", "").replace(",", "."))),
                    )
                )
            pending = None
    if (
        len(groups) != 5
        or groups[3] != groups[4]
        or [len(g) for g in groups] != [78, 58, 78, 58, 58]
    ):
        raise ValueError("Cobertura/layout diferente da Portaria 22/2026 revisada.")
    return dict(zip("ABCD", groups[:4], strict=True))


def import_release(db, manifest_path: Path):
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    # Serialize reviewed releases, including the initially empty catalogue.
    if db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(202610160019)"))
    expected = dict(
        version="SUROC-22-2026",
        act_number="22/2026",
        publication_date="2026-09-29",
        effective_from="2026-09-30",
    )
    if any(data.get(k) != v for k, v in expected.items()):
        raise ValueError("Metadados não correspondem ao ato revisado pelo adaptador.")
    if date.fromisoformat(data["confirmed_through"]) > date.today():
        raise ValueError("Não é possível confirmar vigência futura.")
    if Path(data["document"]).name != data["document"]:
        raise ValueError("Documento deve pertencer ao diretório oficial de fontes.")
    source = urlparse(data["source"])
    if source.scheme != "https" or source.hostname not in {
        "anttlegis.antt.gov.br",
        "anttlegis.datalegis.net",
    }:
        raise ValueError("Fonte não oficial.")
    document = (manifest_path.parent.parent / "sources" / data["document"]).read_bytes()
    if hashlib.sha256(document).hexdigest() != data["source_sha256"]:
        raise ValueError("Hash do documento divergente.")
    # New publication formats require an explicitly reviewed adapter, fail closed.
    if data["adapter"] != "ANTTLEGIS_SUROC_22_2026":
        raise ValueError("Adaptador não revisado.")
    extracted = extract_22(document)
    if extracted != data["tables"]:
        raise ValueError("Coeficientes não correspondem ao documento oficial.")
    checksum = digest(extracted)
    existing = db.scalar(select(AnttVersion).where(AnttVersion.code == data["version"]))
    if existing:
        if (
            existing.coefficients_sha256 != checksum
            or existing.source_sha256 != data["source_sha256"]
        ):
            raise ValueError(
                "Versão imutável; não é permitido sobrescrever coeficientes."
            )
        reviewed = date.fromisoformat(data["confirmed_through"])
        if data["verification"].get("checked_on") != reviewed.isoformat():
            raise ValueError("Confirmação exige registro de revisão na mesma data.")
        if reviewed > existing.confirmed_through:
            existing.confirmed_through = reviewed
            existing.evidence = {
                **existing.evidence,
                **data["verification"],
                "previous_reviews": [
                    *existing.evidence.get("previous_reviews", []),
                    existing.evidence.get("checked_on"),
                ],
            }
        return existing
    start = date.fromisoformat(data["effective_from"])
    end = (
        date.fromisoformat(data["effective_until"])
        if data.get("effective_until")
        else None
    )
    confirmed = date.fromisoformat(data["confirmed_through"])
    if confirmed < start or (end is not None and end < start):
        raise ValueError("Vigência inválida.")
    previous = db.scalars(
        select(AnttVersion).order_by(AnttVersion.effective_from).with_for_update()
    ).all()
    if any(v.effective_from >= start for v in previous):
        raise ValueError("Importe versões em ordem cronológica.")
    for old in previous:
        if old.effective_until is None:
            old.effective_until = start - timedelta(days=1)
    version = AnttVersion(
        code=data["version"],
        regulation=data["regulation"],
        act_type=data["act_type"],
        act_number=data["act_number"],
        publication_date=date.fromisoformat(data["publication_date"]),
        effective_from=start,
        effective_until=end,
        confirmed_through=confirmed,
        source=data["source"],
        source_sha256=data["source_sha256"],
        coefficients_sha256=checksum,
        currency="BRL",
        evidence=data["verification"],
        diesel_reference_price=Decimal(data["diesel_reference_price"]),
    )
    db.add(version)
    db.flush()
    for category, rows in extracted.items():
        for row in rows:
            db.add(
                AnttCoefficient(
                    version_id=version.id,
                    category=category,
                    cargo_type=row["cargo_type"],
                    axle_count=row["axle_count"],
                    ccd=Decimal(row["CCD"]),
                    cc=Decimal(row["CC"]),
                )
            )
    db.flush()
    return version
