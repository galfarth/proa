"""Read-only checks for the dependencies required by the published application."""

from sqlalchemy import text

from app.db.session import get_engine
from app.ml.market.service import load as load_market_model


def check_readiness() -> None:
    # No business records, migrations or training are touched by this probe.
    with get_engine().connect() as connection:
        connection.execute(text("SELECT 1"))
    load_market_model()
