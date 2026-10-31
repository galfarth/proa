"""Download and validate the official IBGE municipality registry."""

import argparse
import gzip
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from urllib.request import Request, urlopen

from app.integrations.municipalities import IBGE_URL, VALID_STATES


def validate_catalog(records):
    if not isinstance(records, list) or not records:
        raise ValueError("empty registry")
    codes = set()
    for item in records:
        code = str(item.get("id", ""))
        micro = (item.get("microrregiao") or {}).get("mesorregiao") or {}
        immediate = (item.get("regiao-imediata") or {}).get(
            "regiao-intermediaria"
        ) or {}
        state = (micro.get("UF") or immediate.get("UF") or {}).get("sigla")
        if (
            len(code) != 7
            or not code.isdigit()
            or not item.get("nome")
            or state not in VALID_STATES
        ):
            raise ValueError("invalid municipality")
        if code in codes:
            raise ValueError("duplicate municipality code")
        codes.add(code)
    return len(codes)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--bundle-output",
        type=Path,
        help="Also persist a gzip snapshot for offline application lookups",
    )
    args = parser.parse_args()
    request = Request(
        IBGE_URL, headers={"Accept": "application/json", "User-Agent": "PROA/1.0"}
    )
    with urlopen(request, timeout=60) as response:
        payload = response.read()
    if payload.startswith(b"\x1f\x8b"):
        payload = gzip.decompress(payload)
    records = json.loads(payload)
    count = validate_catalog(records)
    if args.output.exists():
        raise FileExistsError("Refusing to overwrite existing catalog")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(payload)
    metadata = {
        "source": IBGE_URL,
        "retrieved_at": datetime.now(UTC).isoformat(),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "municipalities": count,
    }
    args.output.with_suffix(".metadata.json").write_text(
        json.dumps(metadata, indent=2), encoding="utf-8"
    )
    if args.bundle_output:
        write_bundle(payload, metadata, args.bundle_output)
    print(json.dumps(metadata))


def write_bundle(payload: bytes, metadata: dict, output: Path):
    """Preserve the original bytes and provenance in a reproducible gzip bundle."""
    if output.exists():
        raise FileExistsError("Refusing to overwrite existing bundle")
    if hashlib.sha256(payload).hexdigest() != metadata["sha256"]:
        raise ValueError("IBGE source integrity check failed")
    if validate_catalog(json.loads(payload)) != metadata["municipalities"]:
        raise ValueError("IBGE source count mismatch")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(gzip.compress(payload, mtime=0))
    output.with_name("ibge_municipalities.metadata.json").write_text(
        json.dumps({**metadata, "compression": "gzip"}, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
