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


def test_offline_bundle_preserves_original_bytes_and_provenance(tmp_path):
    import gzip
    import hashlib
    import json

    import pytest

    from app.ml.preprocessing.ibge_import import write_bundle

    payload = json.dumps(
        [
            {
                "id": 3550308,
                "nome": "São Paulo",
                "microrregiao": {"mesorregiao": {"UF": {"sigla": "SP"}}},
            }
        ]
    ).encode()
    metadata = {
        "source": "https://servicodados.ibge.gov.br/api/v1/localidades/municipios",
        "sha256": hashlib.sha256(payload).hexdigest(),
        "municipalities": 1,
    }
    output = tmp_path / "ibge_municipalities.json.gz"
    write_bundle(payload, metadata, output)
    assert gzip.decompress(output.read_bytes()) == payload
    assert output.read_bytes() == gzip.compress(payload, mtime=0)
    assert json.loads(
        output.with_name("ibge_municipalities.metadata.json").read_text()
    ) == {
        **metadata,
        "compression": "gzip",
    }
    with pytest.raises(FileExistsError):
        write_bundle(payload, metadata, output)
    with pytest.raises(ValueError, match="integrity"):
        write_bundle(b"[]", metadata, tmp_path / "invalid.json.gz")
