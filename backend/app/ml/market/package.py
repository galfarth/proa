"""Package only reviewed public source facts and the selected model for deployment.

Never copies .env, raw directories, database exports or original fiscal documents.
"""

import argparse
import json
import shutil
from pathlib import Path

import pandas as pd

from app.ml.market.acquire import ROOT, sha256
from app.ml.market.importer import registry_from
from app.ml.market.service import load
from app.ml.market.training import ARTIFACTS
from app.ml.preprocessing.conab import UNAVAILABLE, normalized


def copy_checked(source: Path, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and sha256(source) != sha256(target):
        raise ValueError(
            f"Refusing to overwrite a different public bundle: {target.name}"
        )
    shutil.copyfile(source, target)


def package(
    output: Path = ROOT / "bundled",
    processed: Path = ROOT / "data/processed/conab-market-20261029-v2",
) -> dict:
    card, model = load(ARTIFACTS)
    survey = processed / "survey.csv"
    provenance_path = processed / "provenance.json"
    provenance_data = json.loads(provenance_path.read_text(encoding="utf-8"))
    if (
        sha256(survey) != card["dataset_sha256"]
        or provenance_data["dataset_sha256"] != card["dataset_sha256"]
        or any(
            not item["url"].startswith(
                "https://www.gov.br/conab/pt-br/atuacao/logistica/boletim-logistico/"
            )
            for item in provenance_data["sources"]["documents"]
        )
    ):
        raise ValueError("Monthly public survey does not match the selected artifact")
    monthly = output / "monthly-survey" / card["dataset_sha256"]
    copy_checked(survey, monthly / "survey.csv")
    copy_checked(provenance_path, monthly / "provenance.json")
    selected = output / "market" / card["model_version"]
    copy_checked(model, selected / "model.joblib")
    copy_checked(model.parent / "model-card.json", selected / "model-card.json")
    for filename, hash_field in [
        ("evaluated-model.joblib", "evaluated_model_sha256"),
        ("test-predictions.csv", "test_predictions_sha256"),
    ]:
        source = model.parent / filename
        if sha256(source) != card[hash_field]:
            raise ValueError(f"Invalid frozen evaluation file: {filename}")
        copy_checked(source, selected / filename)
    # The pointer is mutable; version directories remain immutable.
    (output / "market/market-current.json").write_bytes(
        (ARTIFACTS / "market-current.json").read_bytes()
    )
    legacy = output / "conab-reviewed"
    csv = ROOT / "data/raw/fretes_historicos.csv"
    registry = ROOT / "data/raw/ibge_municipalities.json"
    review = (
        ROOT.parents[2]
        / "docs/validation/final-acceptance-2026-10-19/conab-source-review.json"
    )
    frame = pd.read_csv(csv, keep_default_na=False)
    evidence = json.loads(review.read_text(encoding="utf-8"))
    if (
        sha256(csv) != evidence["dataset_hash"]
        or set(frame.source) != {"CONAB"}
        or any(frame[k].ne("").any() for k in UNAVAILABLE)
    ):
        raise ValueError("Only the unchanged public CONAB survey may be bundled")
    approved = {d["url"] for d in evidence["documents"]}
    if set(frame.source_url) - approved:
        raise ValueError("Unreviewed source in public legacy survey")
    copy_checked(csv, legacy / "fretes_historicos.csv")
    copy_checked(review, legacy / "source-review.json")
    # Keep original objects for only municipalities referenced in the public CSV.
    wanted = {
        (normalized(r[f"{side}_city"]), r[f"{side}_state"])
        for r in frame.to_dict("records")
        for side in ["origin", "destination"]
    }
    ids = {p["id"] for key, p in registry_from(registry).items() if key in wanted}
    towns = [
        t
        for t in json.loads(registry.read_text(encoding="utf-8"))
        if str(t["id"]) in ids
    ]
    subset = legacy / "ibge_municipalities.json"
    subset.write_text(
        json.dumps(towns, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    provenance = {
        "source": "Public CONAB monthly price surveys and IBGE Localidades",
        "restrictions": (
            "CONAB originals: CC BY-ND 3.0 site footer; no PDF modified or "
            "republished here. Public facts retain source URLs. "
            "No operational/personal data included."
        ),
        "legacy_dataset_sha256": sha256(csv),
        "ibge_original_sha256": sha256(registry),
        "ibge_subset_sha256": sha256(subset),
        "transformation": (
            "Unchanged IBGE municipality objects referenced by public survey names/UFs"
        ),
        "ibge_source": "https://servicodados.ibge.gov.br/api/v1/localidades/municipios",
        "municipalities": len(towns),
        "model_version": card["model_version"],
        "monthly_dataset_sha256": card["dataset_sha256"],
        "monthly_provenance_sha256": sha256(provenance_path),
    }
    (output / "PUBLIC-SOURCES.json").write_text(
        json.dumps(provenance, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return provenance


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "bundled")
    parser.add_argument(
        "--processed",
        type=Path,
        default=ROOT / "data/processed/conab-market-20261029-v2",
    )
    args = parser.parse_args()
    print(
        json.dumps(package(args.output, args.processed), ensure_ascii=False, indent=2)
    )
