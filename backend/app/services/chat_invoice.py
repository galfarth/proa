"""Local explanation of an already scoped invoice; no data sent to the LLM."""

from decimal import Decimal

from app.services import audits


def money(value):
    return (
        f"{Decimal(str(value)):,.2f}".replace(",", "_")
        .replace(".", ",")
        .replace("_", ".")
    )


def explain_invoice(db, profile, invoice):
    carrier = profile.profile_type.value == "CARRIER"
    base = "/carrier" if carrier else "/app"
    answer = (
        f"{invoice['invoice_number']}: valor declarado "
        f"R$ {money(invoice['total_value'])}; "
        f"soma dos CT-es R$ {money(invoice['ctes_total'])}; "
        f"diferença de composição R$ {money(invoice['difference'])}. "
    )
    items = []
    links = [{"label": "Abrir fatura", "to": f"{base}/invoices/{invoice['id']}"}]
    if not carrier:
        # Recheck authorization through the audit service, not just the caller.
        history = audits.history(db, profile, invoice["id"])
        if history:
            latest = history[0]
            failed = [item for item in latest["items"] if not item["passed"]]
            answer += (
                f"A última auditoria registrou {len(failed)} verificações "
                "não atendidas. Consulte as evidências antes de regularizar."
                if failed
                else "A última auditoria não registrou verificações reprovadas."
            )
            items = [{"explanation": item["description"]} for item in failed[:10]]
            links.append(
                {"label": "Abrir auditoria", "to": f"/app/audits/{latest['id']}"}
            )
        else:
            answer += "Esta fatura ainda não possui auditoria."
    else:
        answer += "Consulte as pendências compartilhadas para orientações de correção."
    return dict(
        intent="INVOICE_STATUS", answer=answer, items=items, links=links, examples=[]
    )
