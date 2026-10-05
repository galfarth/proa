"""Read configured company mailbox XMLs without deleting or marking messages read."""

import email
import imaplib
import json
from email.policy import default

from fastapi import HTTPException

from app.core.config import get_settings
from app.services.cte_imports import CteImportService


def synchronize(db, profile, company_id, branch_id):
    service = CteImportService(db, profile)
    configured = get_settings().cte_email_accounts
    accounts = json.loads(configured.get_secret_value()) if configured else {}
    account = accounts.get(str(branch_id))
    if not account or account.get("company_id") != str(company_id):
        raise HTTPException(503, "Caixa de e-mail desta filial ainda não configurada.")
    # Authorization must precede opening even a server-configured mailbox.
    from app.repositories.quotation import memberships

    if not any(
        m.company_id == company_id and (m.branch_id is None or m.branch_id == branch_id)
        for m in memberships(db, profile)
    ):
        raise HTTPException(403, "Filial não autorizada.")
    results = []
    try:
        with imaplib.IMAP4_SSL(
            account["host"], int(account.get("port", 993)), timeout=20
        ) as mailbox:
            mailbox.login(account["username"], account["password"])
            status, _ = mailbox.select(account.get("folder", "INBOX"), readonly=True)
            if status != "OK":
                raise ValueError("Mailbox unavailable")
            status, identifiers = mailbox.uid("search", None, "ALL")
            if status != "OK":
                raise ValueError("Mailbox search failed")
            for uid in identifiers[0].split()[-20:]:
                # Fetch bounded bytes; oversized/truncated messages are not imported.
                status, data = mailbox.uid("fetch", uid, "(BODY.PEEK[]<0.3000000>)")
                if status != "OK":
                    continue
                raw = next((item[1] for item in data if isinstance(item, tuple)), b"")
                if len(raw) >= 3_000_000:
                    continue
                message = email.message_from_bytes(raw, policy=default)
                for attachment in message.iter_attachments():
                    filename = attachment.get_filename() or ""
                    if not filename.lower().endswith(".xml"):
                        continue
                    content = attachment.get_payload(decode=True)
                    if not content or len(content) > 2_000_000:
                        continue
                    xml = content.decode("utf-8-sig")
                    results.append(
                        service.ingest(
                            company_id, branch_id, filename[:240], xml, source="EMAIL"
                        )
                    )
    except (imaplib.IMAP4.error, OSError, ValueError, KeyError, UnicodeError):
        raise HTTPException(
            502,
            "Não foi possível sincronizar a caixa. "
            "Confira a configuração e tente novamente.",
        ) from None
    return results
