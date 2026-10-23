"""Read locally persisted exploratory experiment summaries."""

import json
from pathlib import Path

ARTIFACTS = Path(__file__).resolve().parents[1] / "artifacts"


def list_experiments():
    results = []
    for path in sorted(ARTIFACTS.glob("*/model-card.json")):
        try:
            card = json.loads(path.read_text(encoding="utf-8"))
            if card.get("status") != "EXPLORATORY_ONLY":
                continue
            results.append(
                {
                    key: card.get(key)
                    for key in (
                        "model_version",
                        "trained_at",
                        "sklearn_version",
                        "models",
                        "selected_by_validation_only",
                        "selection_rule",
                        "features",
                        "partitions",
                        "limitations",
                    )
                }
            )
        except (OSError, ValueError, AttributeError):
            continue
    return results
