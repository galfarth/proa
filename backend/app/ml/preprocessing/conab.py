"""Monthly public price surveys. Never coerce them into shipment observations."""

import hashlib
import json
import unicodedata
from pathlib import Path
from urllib.parse import urlparse

import pandas as pd

CATEGORICAL = ["origin_city", "origin_state", "destination_city", "destination_state"]
NUMERIC = ["distance_km", "month", "year"]
MAPPING = {"observation_date": "date", "freight_per_ton_brl": "freight_per_ton"}
UNAVAILABLE = ["product", "packaging", "vehicle_type", "axle_count", "volume_t"]


def normalized(value):
    return "".join(
        c
        for c in unicodedata.normalize("NFKD", str(value).casefold())
        if not unicodedata.combining(c)
    ).strip()


def load_survey(path: Path, municipalities: Path):
    raw = pd.read_csv(path, keep_default_na=False, encoding="utf-8-sig")
    required = set(
        CATEGORICAL
        + [
            "distance_km",
            "observation_date",
            "year",
            "month",
            "quarter",
            "freight_per_ton_brl",
            "value_unit",
            "route_key",
            "source_url",
            "source",
        ]
    )
    if required - set(raw):
        raise ValueError(f"Missing columns: {sorted(required - set(raw))}")
    places = set()
    for town in json.loads(municipalities.read_text(encoding="utf-8")):
        region = (town.get("microrregiao") or {}).get("mesorregiao") or {}
        uf = region.get("UF") or town["regiao-imediata"]["regiao-intermediaria"]["UF"]
        places.add((normalized(town["nome"]), uf["sigla"]))
    accepted, rejected = [], []
    seen = set()
    for line, row in enumerate(raw.to_dict("records"), 2):
        reasons = []
        try:
            date = pd.Timestamp(row["observation_date"])
            distance, target = (
                float(row["distance_km"]),
                float(row["freight_per_ton_brl"]),
            )
            if (
                pd.isna(date)
                or date.day != 1
                or date.date() > pd.Timestamp.today().date()
            ):
                reasons.append("INVALID_MONTH")
            if (date.year, date.month, date.quarter) != (
                int(row["year"]),
                int(row["month"]),
                int(row["quarter"]),
            ):
                reasons.append("INCONSISTENT_PERIOD")
            if not 0 < distance <= 10000 or not 0 < target <= 100000:
                reasons.append("INVALID_RANGE")
            if row["value_unit"] != "BRL_PER_TON" or row["source"] != "CONAB":
                reasons.append("INVALID_UNIT_OR_SOURCE")
            url = urlparse(row["source_url"])
            if (
                url.scheme != "https"
                or url.hostname != "www.gov.br"
                or not url.path.startswith("/conab/")
            ):
                reasons.append("UNTRUSTED_SOURCE")
            for side in ["origin", "destination"]:
                if (
                    normalized(row[side + "_city"]),
                    row[side + "_state"],
                ) not in places:
                    reasons.append("UNRESOLVED_" + side.upper() + "_MUNICIPALITY")
            route = (
                f"{row['origin_city']}/{row['origin_state']}->"
                f"{row['destination_city']}/{row['destination_state']}"
            )
            if row["route_key"] != route:
                reasons.append("INCONSISTENT_ROUTE_KEY")
            key = (str(date.date()), route)
            if key in seen:
                reasons.append("DUPLICATE_ROUTE_MONTH")
            seen.add(key)
        except (ValueError, TypeError):
            reasons.append("INVALID_TYPE")
        if reasons:
            rejected.append(
                {
                    "csv_line": line,
                    "reasons": reasons,
                    "route_key": row["route_key"],
                    "source_url": row["source_url"],
                }
            )
        else:
            accepted.append(
                {
                    **row,
                    "date": date.date(),
                    "distance_km": distance,
                    "freight_per_ton": target,
                    "csv_line": line,
                }
            )
    frame = pd.DataFrame(accepted)
    if not frame.empty:
        frame = frame.sort_values(["date", "route_key"]).reset_index(drop=True)
    parsed_dates = pd.to_datetime(raw.observation_date, errors="coerce").dropna()
    calendar_months = (
        set(
            pd.date_range(parsed_dates.min(), parsed_dates.max(), freq="MS").strftime(
                "%Y-%m"
            )
        )
        if not parsed_dates.empty
        else set()
    )
    report = {
        "input_rows": len(raw),
        "accepted_rows": len(frame),
        "rejected_rows": rejected,
        "mapping": MAPPING,
        "unavailable_not_imputed": UNAVAILABLE,
        "dataset_hash": hashlib.sha256(path.read_bytes()).hexdigest(),
        "municipality_registry_hash": hashlib.sha256(
            municipalities.read_bytes()
        ).hexdigest(),
        "observation_unit": "MONTHLY_PRICE_SURVEY",
        "date_resolution": "MONTH",
        "missing_months": sorted(
            calendar_months - set(parsed_dates.dt.strftime("%Y-%m"))
        ),
    }
    return frame, report
