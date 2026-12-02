"""Conservative extraction of factual R$/t tables from original CONAB PDFs.

Merged cells are propagated only inside the same table. Ambiguous municipalities,
other units, missing prices and unparseable rows are recorded and excluded.
"""

import argparse
import json
import re
from collections import Counter
from datetime import date
from pathlib import Path

import pandas as pd
import pdfplumber

from app.ml.market.acquire import DEFAULT, ROOT, sha256
from app.ml.preprocessing.conab import normalized

MONTHS = {
    m: i
    for i, m in enumerate(
        [
            "jan",
            "fev",
            "mar",
            "abr",
            "mai",
            "jun",
            "jul",
            "ago",
            "set",
            "out",
            "nov",
            "dez",
        ],
        1,
    )
}


def period(text: str) -> str | None:
    match = re.fullmatch(r"([a-z]{3})[/. -](\d{2}|\d{4})", normalized(text))
    if not match or match[1] not in MONTHS:
        return None
    year = int(match[2]) + (2000 if len(match[2]) == 2 else 0)
    return f"{year:04d}-{MONTHS[match[1]]:02d}"


def place(text: str, registry: dict) -> dict | None:
    text = " ".join(text.split())
    match = re.fullmatch(r"(.+?)\s*(?:\(([A-Z]{2})\)|/([A-Z]{2}))", text)
    if not match:
        return None
    return registry.get((normalized(match[1]), match[2] or match[3]))


def number(text: str) -> float:
    # CONAB tables use decimal comma; never interpret SI or an empty cell as zero.
    if not re.fullmatch(r"\d+(?:\.\d{3})*(?:,\d+)?", text.strip()):
        raise ValueError("MISSING_OR_INVALID_NUMBER")
    return float(text.strip().replace(".", "").replace(",", "."))


def registry_from(path: Path) -> dict:
    registry = {}
    for town in json.loads(path.read_text(encoding="utf-8")):
        region = (town.get("microrregiao") or {}).get("mesorregiao") or {}
        uf = region.get("UF") or town["regiao-imediata"]["regiao-intermediaria"]["UF"]
        registry[(normalized(town["nome"]), uf["sigla"])] = {
            "id": str(town["id"]),
            "city": town["nome"],
            "state": uf["sigla"],
        }
    return registry


def extract_document(path: Path, source: dict, registry: dict) -> tuple[list, list]:
    accepted, excluded = [], []
    with pdfplumber.open(path) as pdf:
        for page_index, page in enumerate(pdf.pages, 1):
            for table_index, table in enumerate(page.find_tables(), 1):
                rows = table.extract()
                top = " ".join(str(cell or "") for row in rows[:4] for cell in row)
                # "R$/t" until Oct/2026; "R$ / tonelada" from the Nov/2026 bulletin.
                if (
                    not re.search(r"R\$\s*/\s*t(?:on(?:elada)?)?\b", top)
                    or "saca" in top.casefold()
                ):
                    continue
                header_index = next(
                    (
                        i
                        for i, row in enumerate(rows[:5])
                        if any("ORIGEM" in str(cell) for cell in row)
                    ),
                    None,
                )
                if header_index is None:
                    excluded.append(
                        {
                            "file": path.name,
                            "page": page_index,
                            "reason": "NO_EXPLICIT_HEADER",
                        }
                    )
                    continue
                headers = []
                for box, text in zip(
                    table.rows[header_index].cells, rows[header_index], strict=True
                ):
                    if box is None or not text:
                        continue
                    cleaned = " ".join(text.split())
                    field = (
                        "origin"
                        if "ORIGEM" in cleaned
                        else "destination"
                        if "DESTINO" in cleaned
                        else "distance"
                        if cleaned == "KM"
                        else period(cleaned)
                    )
                    if field:
                        headers.append((box[0], box[2], field))
                if not {"origin", "destination", "distance"}.issubset(
                    {h[2] for h in headers}
                ):
                    continue
                # Some PDFs have broken grid cells: two origin groups merged
                # together, or the final digit of KM in a separate physical row.
                # Reject the whole table instead of carrying an origin across an
                # uncertain boundary or silently truncating a distance.
                unsafe = False
                for idx in range(header_index + 1, len(rows)):
                    fields = {}
                    for box, text in zip(table.rows[idx].cells, rows[idx], strict=True):
                        if box is None or not text:
                            continue
                        center = (box[0] + box[2]) / 2
                        key = next(
                            (k for lo, hi, k in headers if lo <= center <= hi), None
                        )
                        if key:
                            fields[key] = text
                        if (
                            key in {"origin", "destination"}
                            and len(re.findall(r"\([A-Z]{2}\)|/[A-Z]{2}\b", text)) > 1
                        ):
                            unsafe = True
                        if key == "distance" and re.search(r"\d\s*\n\s*\d", text):
                            unsafe = True
                    # A lone KM fragment is unsafe; a source/footnote line merged
                    # into the grid (Nov/2026 layout) carries no figure at all.
                    if set(fields) == {"distance"} and re.search(
                        r"\d", fields["distance"]
                    ):
                        unsafe = True
                if unsafe:
                    excluded.append(
                        {
                            "file": path.name,
                            "page": page_index,
                            "table": table_index,
                            "reason": "AMBIGUOUS_TABLE_GRID",
                        }
                    )
                    continue
                previous = {"origin": None, "destination": None}
                for row_index in range(header_index + 1, len(rows)):
                    values = {}
                    for box, text in zip(
                        table.rows[row_index].cells, rows[row_index], strict=True
                    ):
                        if box is None or not text:
                            continue
                        center = (box[0] + box[2]) / 2
                        key = next(
                            (k for lo, hi, k in headers if lo <= center <= hi), None
                        )
                        if key:
                            values[key] = " ".join(text.split())
                    if not values or not any(re.match(r"^20\d\d-", k) for k in values):
                        continue
                    evidence = {
                        "file": path.name,
                        "page": page_index,
                        "table": table_index,
                        "row": row_index + 1,
                    }
                    for side in previous:
                        if side in values:
                            previous[side] = place(values[side], registry)
                    if not all(previous.values()):
                        excluded.append(
                            {
                                **evidence,
                                "reason": "UNRESOLVED_OR_AMBIGUOUS_MUNICIPALITY",
                                "labels": {k: values.get(k) for k in previous},
                            }
                        )
                        continue
                    try:
                        distance = number(values.get("distance", ""))
                        if not 0 < distance <= 10000:
                            raise ValueError("INVALID_DISTANCE")
                    except ValueError:
                        excluded.append(
                            {**evidence, "reason": "MISSING_OR_INVALID_DISTANCE"}
                        )
                        continue
                    origin, destination = previous["origin"], previous["destination"]
                    for month, price in values.items():
                        if not re.fullmatch(r"20\d\d-\d\d", month):
                            continue
                        try:
                            rate = number(price)
                            if (
                                not 0 < rate <= 100000
                                or month > date.today().strftime("%Y-%m")
                                or (
                                    source.get("published_at")
                                    and month > source["published_at"][:7]
                                )
                            ):
                                raise ValueError("INVALID_PRICE_OR_MONTH")
                        except ValueError:
                            excluded.append(
                                {
                                    **evidence,
                                    "month": month,
                                    "reason": "MISSING_OR_INVALID_PRICE",
                                }
                            )
                            continue
                        accepted.append(
                            {
                                "month": month,
                                "route_id": f"{origin['id']}>{destination['id']}",
                                **{
                                    f"{side}_{key}": value
                                    for side, city in [
                                        ("origin", origin),
                                        ("destination", destination),
                                    ]
                                    for key, value in city.items()
                                },
                                "source_distance_km": distance,
                                "price_brl_t": rate,
                                "source_file": path.name,
                                "source_page": page_index,
                                "source_table": table_index,
                                "source_url": source["url"],
                                "published_at": source.get("published_at"),
                                "modified_at": source.get("modified_at"),
                            }
                        )
    return accepted, excluded


def run(raw: Path, output: Path) -> dict:
    manifest = json.loads((raw / "sources.json").read_text(encoding="utf-8"))
    registry_path = raw / manifest["municipalities"]["file"]
    if sha256(registry_path) != manifest["municipalities"]["sha256"]:
        raise ValueError("IBGE hash mismatch")
    registry = registry_from(registry_path)
    records, excluded = [], []
    for source in manifest["documents"]:
        path = raw / source["file"]
        if path.name != source["file"] or sha256(path) != source["sha256"]:
            raise ValueError("CONAB hash mismatch")
        observations, rejected = extract_document(path, source, registry)
        records.extend(observations)
        excluded.extend(rejected)
    frame = pd.DataFrame(records)
    if frame.empty:
        raise ValueError("No valid R$/t observations extracted")
    # Earliest retrieved publication wins. Historical columns do not add copies.
    frame = frame.sort_values(
        ["published_at", "source_file", "source_page"], na_position="last"
    )
    duplicates = []
    unique = []
    for (route, month), group in frame.groupby(["route_id", "month"], sort=True):
        first = group.iloc[0].to_dict()
        unique.append(first)
        for other in group.iloc[1:].to_dict("records"):
            duplicates.append(
                {
                    "route_id": route,
                    "month": month,
                    "kept_source": first["source_file"],
                    "excluded_source": other["source_file"],
                    "conflicting_price": first["price_brl_t"] != other["price_brl_t"],
                    "conflicting_distance": first["source_distance_km"]
                    != other["source_distance_km"],
                }
            )
    frame = pd.DataFrame(unique).sort_values(["month", "route_id"])
    output.mkdir(parents=True, exist_ok=False)
    frame.to_csv(output / "survey.csv", index=False)
    report = {
        "schema_version": 1,
        "observation_unit": "MONTHLY_ROUTE_PRICE_SURVEY",
        "unit": "BRL_PER_TON",
        "sources": manifest,
        "extracted_cells": len(records),
        "records": len(frame),
        "routes": int(frame.route_id.nunique()),
        "months": sorted(frame.month.unique().tolist()),
        "dataset_sha256": sha256(output / "survey.csv"),
        "exclusions_by_reason": dict(Counter(r["reason"] for r in excluded)),
        "excluded": excluded,
        "duplicates": duplicates,
        "transformations": [
            "Only explicit R$/t table headers; R$/saca and other units excluded",
            "Decimal comma parsed; missing/SI/zero prices excluded, not imputed",
            "Municipalities matched to IBGE by accent-insensitive name and UF",
            "Merged origin/destination inherited only within the same table",
            "Ambiguous multi-place cells and unresolved names excluded",
            "One observation per IBGE route/month; earliest retrieved publication kept",
            "Reported KM preserved; no road distance calculated or inferred",
            "No product, volume, vehicle, packaging or axles fabricated",
        ],
    }
    (output / "provenance.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return {
        k: v
        for k, v in report.items()
        if k not in {"sources", "excluded", "duplicates"}
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=DEFAULT)
    parser.add_argument(
        "--output", type=Path, default=ROOT / "data/processed/conab-market-20261029-v2"
    )
    args = parser.parse_args()
    print(json.dumps(run(args.raw, args.output), indent=2, ensure_ascii=False))
