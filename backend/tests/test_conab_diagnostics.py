import pandas as pd

from app.ml.evaluation.conab_diagnostics import unseen_split


def test_route_holdout_excludes_all_history_and_is_reproducible():
    train = pd.DataFrame({"route_key": [str(i) for i in range(20)] * 2})
    test = pd.DataFrame({"route_key": [str(i) for i in range(20)]})
    seen, unseen = unseen_split(train, test, 42)
    assert len(unseen) == 4
    assert not set(seen.route_key) & set(unseen.route_key)
    assert len(seen) == 32
    again = unseen_split(train, test, 42)
    assert again[0].equals(seen) and again[1].equals(unseen)
