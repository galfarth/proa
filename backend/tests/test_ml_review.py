"""Tiny test-only records: never training data or production model artifacts."""

import hashlib
import json
from datetime import date

from app.ml.preprocessing.review import review
from app.ml.training.train import train

HEADER = (
    "date,origin_city,origin_state,destination_city,destination_state,"
    "distance_km,product,packaging,antt_cargo_type,volume_t,vehicle_type,"
    "axle_count,freight_total,freight_per_ton\n"
)
ROW = (
    "2024-01-01,Origem,SC,Destino,MT,100,Produto,Embalagem,"
    "Carga geral,10,Carreta,6,1000,100\n"
)


def manifest(path, **changes):
    data = dict(
        dataset_sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        source_description="Test fixture, not real freight history",
        source_reference="pytest://test-only",
        usage_authorization="Test only",
        reviewed_by="Test reviewer",
        reviewed_at=date.today().isoformat(),
        observation_unit="SHIPMENT",
        synthetic=False,
    )
    path.with_suffix(".source.json").write_text(json.dumps(data | changes))


def test_missing_dataset_and_provenance_never_train(tmp_path):
    path = tmp_path / "fretes_historicos.csv"
    assert review(path)["reason"] == "DATASET_MISSING"
    path.write_text(HEADER + ROW)
    assert review(path)["reason"] == "PROVENANCE_REVIEW_REQUIRED"
    assert train(path, tmp_path / "artifacts")["status"] == "INSUFFICIENT_DATA"
    assert not (tmp_path / "artifacts").exists()


def test_review_hash_schema_and_temporal_sufficiency(tmp_path):
    path = tmp_path / "fretes_historicos.csv"
    path.write_text(HEADER + ROW)
    manifest(path, dataset_sha256="0" * 64)
    assert review(path)["reason"] == "PROVENANCE_HASH_MISMATCH"
    manifest(path)
    assert review(path)["reason"] == "INSUFFICIENT_TEMPORAL_HISTORY"
    path.write_text("wrong,columns\n1,2\n")
    assert review(path)["reason"] == "INVALID_SCHEMA_OR_CSV"


def test_invalid_rows_cannot_be_silently_removed_for_training(tmp_path):
    path = tmp_path / "fretes_historicos.csv"
    path.write_text(HEADER + ROW + ROW.replace("1000,100", "1000,999"))
    manifest(path)
    report = review(path)
    assert report["reason"] == "INVALID_HISTORICAL_RECORDS"
    assert report["quality"]["invalid_rows"] == [3]
