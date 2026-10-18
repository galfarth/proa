"""Auditable dataset preflight. Never generates data or trains a model."""

import hashlib
import json
from datetime import date
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.ml.preprocessing.dataset import load_dataset, temporal_split

DATASET = Path(__file__).resolve().parents[1] / "data/raw/fretes_historicos.csv"


class Provenance(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    dataset_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    source_description: str = Field(min_length=10, max_length=2000)
    source_reference: str = Field(min_length=5, max_length=2000)
    usage_authorization: str = Field(min_length=5, max_length=1000)
    reviewed_by: str = Field(min_length=2, max_length=160)
    reviewed_at: date
    observation_unit: Literal["SHIPMENT"]
    synthetic: Literal[False]


def review(path: Path = DATASET):
    if not path.is_file():
        return {
            "status": "MODEL_NOT_TRAINED",
            "reason": "DATASET_MISSING",
            "required_file": str(path),
        }
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    result = {"status": "INSUFFICIENT_DATA", "dataset_hash": digest}
    try:
        frame, quality = load_dataset(path)
    except (ValueError, OSError):
        return result | {"reason": "INVALID_SCHEMA_OR_CSV"}
    result["quality"] = quality
    source = path.with_suffix(".source.json")
    try:
        provenance = Provenance.model_validate_json(source.read_text())
    except (OSError, ValidationError):
        return result | {
            "reason": "PROVENANCE_REVIEW_REQUIRED",
            "required_file": str(source),
        }
    if provenance.dataset_sha256 != digest:
        return result | {"reason": "PROVENANCE_HASH_MISMATCH"}
    if provenance.reviewed_at > date.today():
        return result | {"reason": "INVALID_REVIEW_DATE"}
    if quality["invalid_rows"] or frame.empty or (frame.date > date.today()).any():
        return result | {"reason": "INVALID_HISTORICAL_RECORDS"}
    try:
        parts = temporal_split(frame)
    except ValueError:
        return result | {"reason": "INSUFFICIENT_TEMPORAL_HISTORY"}
    return result | {
        "status": "READY_FOR_TRAINING",
        "reason": None,
        "provenance": provenance.model_dump(mode="json"),
        "partitions": {
            name: {
                "rows": len(part),
                "from": str(part.date.min()),
                "until": str(part.date.max()),
            }
            for name, part in zip(["TRAIN", "VALIDATION", "TEST"], parts, strict=True)
        },
    }


if __name__ == "__main__":
    print(json.dumps(review(), ensure_ascii=False, indent=2))
