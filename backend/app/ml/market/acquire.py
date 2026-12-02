"""Download public originals once. No account, credential or operational data."""

import argparse
import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
INDEX = "https://www.gov.br/conab/pt-br/atuacao/logistica/boletim-logistico"
IBGE = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
DEFAULT = ROOT / "data/raw/conab-public-20261202"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch(url: str, path: Path) -> None:
    if path.exists():
        return
    response = httpx.get(url, follow_redirects=True, timeout=60)
    response.raise_for_status()
    if path.suffix == ".pdf" and not response.content.startswith(b"%PDF-"):
        raise ValueError(f"Not a PDF: {url}")
    temporary = path.with_suffix(path.suffix + ".part")
    temporary.write_bytes(response.content)
    temporary.replace(path)


def page_date(html: str, name: str) -> str | None:
    match = re.search(rf'class="{name}".*?class="value">\s*([^<]+)', html, re.S)
    if not match:
        return None
    return datetime.strptime(match[1].strip(), "%d/%m/%Y %Hh%M").isoformat()


def acquire(output: Path = DEFAULT) -> dict:
    output.mkdir(parents=True, exist_ok=True)
    fetch(INDEX, output / "index.html")
    html = (output / "index.html").read_text(encoding="utf-8")
    urls = sorted(
        {
            link.removesuffix("/view")
            for link in re.findall(r'href=["\']([^"\']+)', html)
            if link.startswith(INDEX + "/")
            and link.endswith(".pdf/view")
            and re.search(r"202[456]", link)
        }
    )
    if not urls:
        raise ValueError("CONAB index contains no supported PDF links")

    def document(url: str) -> dict:
        filename = url.rsplit("/", 1)[1]
        fetch(url + "/@@download/file", output / filename)
        view = output / (filename + ".view.html")
        fetch(url + "/view", view)
        text = view.read_text(encoding="utf-8")
        published = page_date(text, "documentPublished")
        modified = page_date(text, "documentModified")
        if published and published[:10] > datetime.now(UTC).date().isoformat():
            raise ValueError(f"Future publication date: {filename}")
        return {
            "institution": "Companhia Nacional de Abastecimento (CONAB)",
            "url": url + "/@@download/file",
            "metadata_url": url + "/view",
            "file": filename,
            "sha256": sha256(output / filename),
            "metadata_sha256": sha256(view),
            "published_at": published,
            "modified_at": modified,
            "license": "CC BY-ND 3.0 (site footer); originals preserved unchanged",
            "observation_unit": "MONTHLY_ROUTE_PRICE_SURVEY",
            "monetary_unit": "nominal BRL per metric tonne (R$/t tables only)",
            "distance_unit": "km as reported by CONAB; method not independently known",
        }

    with ThreadPoolExecutor(max_workers=4) as pool:
        documents = list(pool.map(document, urls))
    fetch(IBGE, output / "ibge-municipalities.json")
    manifest = {
        "schema_version": 1,
        "accessed_at": datetime.now(UTC).isoformat(),
        "index_url": INDEX,
        "index_sha256": sha256(output / "index.html"),
        "documents": documents,
        "municipalities": {
            "institution": "IBGE",
            "url": IBGE,
            "file": "ibge-municipalities.json",
            "sha256": sha256(output / "ibge-municipalities.json"),
            "unit": "municipality identifier and UF; no distance inferred",
        },
        "availability_limitation": (
            "Page publication dates describe the retrieved documents. No archived "
            "version proves that today's PDF bytes were available at first release; "
            "evaluation is retrospective, not point-in-time certified."
        ),
    }
    (output / "sources.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT)
    args = parser.parse_args()
    result = acquire(args.output)
    print(
        json.dumps({"documents": len(result["documents"]), "output": str(args.output)})
    )
