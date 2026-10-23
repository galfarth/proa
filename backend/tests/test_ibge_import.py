from app.ml.preprocessing.ibge_import import validate_catalog


def test_official_catalog_validation_rejects_duplicate_codes():
    import pytest

    item = {
        "id": 3550308,
        "nome": "Sao Paulo",
        "microrregiao": {"mesorregiao": {"UF": {"sigla": "SP"}}},
    }
    assert validate_catalog([item]) == 1
    with pytest.raises(ValueError, match="duplicate"):
        validate_catalog([item, item])
