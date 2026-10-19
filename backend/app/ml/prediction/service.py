import json
import math
from pathlib import Path

from app.ml.schemas.dataset import FreightFeatures

ROOT = Path(__file__).resolve().parents[1]


def status(artifacts=ROOT / "artifacts"):
    manifest = artifacts / "current.json"
    if not manifest.exists():
        return {
            "status": "MODEL_NOT_TRAINED",
            "message": (
                "Previsão para esta operação indisponível: o experimento histórico "
                "é exploratório e não foi promovido para uso operacional."
            ),
        }
    version = json.loads(manifest.read_text())["version"]
    directory = (artifacts / version).resolve()
    if directory.parent != artifacts.resolve():
        raise ValueError("Artefato inválido")
    return json.loads((directory / "model-card.json").read_text())


def predict(request: FreightFeatures, artifacts=ROOT / "artifacts"):
    card = status(artifacts)
    if card["status"] != "READY":
        return card
    # Only local, administrator-produced artifacts are deserialized.
    import joblib
    import pandas as pd

    from app.ml.preprocessing.dataset import features

    frame = features(pd.DataFrame([request.model_dump()]))
    out_of_domain = any(
        frame.iloc[0][k] not in values for k, values in card["categories"].items()
    ) or any(
        not bounds[0] <= frame.iloc[0][k] <= bounds[1]
        for k, bounds in card["numeric_ranges"].items()
    )
    if out_of_domain:
        return {
            "status": "INSUFFICIENT_DATA",
            "message": "Operação fora do domínio observado no treinamento.",
            "model_version": card["model_version"],
        }
    model = joblib.load(artifacts / card["model_version"] / "model.joblib")
    value = float(model.predict(frame)[0])
    if not math.isfinite(value) or value <= 0:
        return {"status": "INSUFFICIENT_DATA", "message": "Estimativa não confiável."}
    return {
        **card,
        "freight_per_ton": round(value, 2),
        "freight_total": round(value * request.volume_t, 2),
    }
