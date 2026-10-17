"""Operator-controlled update: discover official acts, review, then import atomically.

python -m app.domain.antt.update check --output /tmp/antt-review.json
python -m app.domain.antt.update import --manifest <reviewed-manifest.json>
A successful fetch never extends validity or automatically activates coefficients.
"""

import argparse
import hashlib
import json
from datetime import UTC, datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.domain.antt.importing import import_release
from app.models.antt import AnttVersion

SOURCES = (
    "https://www.gov.br/antt/pt-br/assuntos/cargas/politica-nacional-de-pisos-minimos-de-frete",
    "https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirResenhaAnoAto&cod_menu=7782&cod_modulo=421",
    "https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=5408&cod_modulo=161&numeroAto=00005867&seqAto=000&orgao=DG%2FANTT%2FMI&tipo=RES&valorAno=2020",
)
HOSTS = {"www.gov.br", "anttlegis.antt.gov.br", "anttlegis.datalegis.net"}


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.href, self.label = [], None, ""

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href, self.label = dict(attrs).get("href"), ""

    def handle_data(self, data):
        if self.href:
            self.label += data

    def handle_endtag(self, tag):
        if tag == "a" and self.href:
            self.links.append((self.href, " ".join(self.label.split())))
            self.href = None


def fetch_official(client, url):
    for _ in range(4):
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.hostname not in HOSTS:
            raise ValueError("Redirecionamento para fonte não autorizada.")
        with client.stream("GET", url) as response:
            if response.is_redirect:
                url = urljoin(url, response.headers["location"])
                continue
            response.raise_for_status()
            chunks, size = [], 0
            for chunk in response.iter_bytes():
                size += len(chunk)
                if size > 5_000_000:
                    raise ValueError("Documento excede limite de importação.")
                chunks.append(chunk)
            content = b"".join(chunks)
            encoding = response.encoding or "utf-8"
            return url, content, content.decode(encoding, errors="replace")
    raise ValueError("Redirecionamentos excessivos.")


def discover(client):
    report = {
        "checked_at": datetime.now(UTC).isoformat(),
        "status": "REVIEW_REQUIRED",
        "sources": [],
    }
    for source in SOURCES:
        try:
            url, raw, document = fetch_official(client, source)
            parser = Links()
            parser.feed(document)
            acts = []
            for href, title in parser.links:
                target = urljoin(url, href)
                if (
                    any(
                        word in title.lower()
                        for word in ("portaria", "resolução", "frete")
                    )
                    and urlparse(target).hostname in HOSTS
                ):
                    acts.append({"title": title, "url": target})
            if not acts:
                raise ValueError(
                    "Nenhum ato identificado; revisar formato manualmente."
                )
            report["sources"].append(
                {
                    "url": url,
                    "sha256": hashlib.sha256(raw).hexdigest(),
                    "candidates": acts,
                }
            )
        except (httpx.HTTPError, ValueError):
            report["status"] = "UPDATE_FAILED"
            report["sources"].append(
                {
                    "url": source,
                    "error": "Consulta indisponível ou formato não reconhecido. "
                    "Última versão preservada.",
                }
            )
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("check").add_argument("--output", type=Path, required=True)
    sub.add_parser("import").add_argument("--manifest", type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.action == "check":
            with httpx.Client(timeout=20, follow_redirects=False) as client:
                report = discover(client)
            args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2))
            with Session(get_engine()) as db, db.begin():
                latest = db.scalar(
                    select(AnttVersion)
                    .order_by(AnttVersion.effective_from.desc())
                    .limit(1)
                )
                if latest:
                    latest.evidence = {**latest.evidence, "update_check": report}
            print(
                report["status"] + ": revise o relatório; vigência não foi prorrogada."
            )
        else:
            with Session(get_engine()) as db, db.begin():
                release = import_release(db, args.manifest)
                print(f"Versão validada: {release.code}")
    except Exception as exc:
        # Avoid DB connection details and environment values in operator output.
        print(
            f"Atualização não aplicada ({type(exc).__name__}). "
            "Dados anteriores preservados."
        )
        raise SystemExit(1) from None


if __name__ == "__main__":
    main()
