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
    print(json.dumps(metadata))


if __name__ == "__main__":
    main()
