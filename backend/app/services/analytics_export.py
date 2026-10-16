"""Exports share the authorized dashboard dataset; no independent query path."""

import csv
from io import BytesIO, StringIO

from openpyxl import Workbook


def safe(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def export(data, format):
    records = [
        ["Seção", "Identificador", "Situação / medida", "Valor", "Diferença"],
        ["Período", data["period"]["from"], data["period"]["to"], "", ""],
        *[["Indicador", k, "Atual", v, ""] for k, v in data["current"].items()],
        *[["Indicador", k, "Anterior", v, ""] for k, v in data["previous"].items()],
        *[
            ["Fatura", r["number"], r["status"], r["value"], r["difference"]]
            for r in data["invoice_details"]
        ],
        *[
            ["Limitação", str(i + 1), text, "", ""]
            for i, text in enumerate(data["limitations"])
        ],
    ]
    records = [[safe(v) for v in row] for row in records]
    if format == "csv":
        out = StringIO()
        writer = csv.writer(out, delimiter=";")
        writer.writerows(records)
        return out.getvalue().encode("utf-8-sig"), "text/csv; charset=utf-8"
    book = Workbook(write_only=True)
    sheet = book.create_sheet("PROA")
    for row in records:
        sheet.append(row)
    out = BytesIO()
    book.save(out)
    return (
        out.getvalue(),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
