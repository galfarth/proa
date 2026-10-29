"""Importable estimators: artifacts must never refer to a CLI __main__ module."""

from sklearn.base import BaseEstimator, RegressorMixin


class PreviousMonthRegressor(RegressorMixin, BaseEstimator):
    def fit(self, x, y=None):
        return self

    def predict(self, x):
        return x["lag_price"].to_numpy(dtype=float)
