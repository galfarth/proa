"""Reviewed, non-operational summary of the CONAB retrospective experiment."""

import json
from pathlib import Path

SUMMARY_PATH = Path(__file__).with_name("conab_experiment_summary.json")


def load_experiment_summary():
    """Load aggregate evidence; this never loads or promotes a prediction model."""
    return json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))
