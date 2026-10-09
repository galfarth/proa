"""Deterministic validation before any trainable transformation."""

from pathlib import Path

import pandas as pd

from app.ml.schemas.dataset import FreightRow

CATEGORICAL = [
    "origin_city",
    "origin_state",
    "destination_city",
    "destination_state",
    "product",
    "packaging",
    "antt_cargo_type",
    "vehicle_type",
]
NUMERIC = ["distance_km", "volume_t", "axle_count", "month", "year"]
FEATURES = CATEGORICAL + NUMERIC
TARGET = "freight_per_ton"


def features(frame):
    frame = frame.copy()
    dates = pd.to_datetime(frame["date"])
    frame["month"], frame["year"] = dates.dt.month, dates.dt.year
    return frame[FEATURES]


def load_dataset(path: Path):
    raw = pd.read_csv(path, keep_default_na=False)
    required = {
        k for k, field in FreightRow.model_fields.items() if field.is_required()
    }
    missing = required - set(raw.columns)
    if missing:
        raise ValueError(f"Colunas obrigatórias ausentes: {sorted(missing)}")
    rows, invalid = [], []
    for index, record in enumerate(raw.to_dict("records"), start=2):
        try:
            cleaned = {k: (None if v == "" else v) for k, v in record.items()}
            rows.append(FreightRow.model_validate(cleaned).model_dump())
        except ValueError:
            invalid.append(index)
    frame = pd.DataFrame(rows)
    before = len(frame)
    if not frame.empty:
        frame = frame.drop_duplicates().sort_values("date").reset_index(drop=True)
    return frame, {
        "invalid_rows": invalid,
        "duplicates_removed": before - len(frame),
        "input_rows": len(raw),
        "valid_rows": len(frame),
    }


def temporal_split(frame, minimum=30):
    """Keep the same date in one partition; never randomize chronology."""
    if len(frame) < minimum:
        raise ValueError("INSUFFICIENT_DATA")
    dates = sorted(frame.date.unique())
    if len(dates) < 10:
        raise ValueError("INSUFFICIENT_DATA")
    validation_start, test_start = (
        dates[int(len(dates) * 0.6)],
        dates[int(len(dates) * 0.8)],
    )
    parts = (
        frame[frame.date < validation_start],
        frame[(frame.date >= validation_start) & (frame.date < test_start)],
        frame[frame.date >= test_start],
    )
    if any(len(p) < 2 for p in parts):
        raise ValueError("INSUFFICIENT_DATA")
    return parts
