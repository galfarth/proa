"""Server-owned grants. Auth metadata and client input never assign permissions."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

import httpx
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.company import Branch, Company, CompanyMembership
from app.models.invitation import AccountInvitation
from app.models.user_profile import UserProfile
from app.schemas.invitation import InvitationInput
from app.services.administration import log
from app.services.quotation import commit
from app.services.quotation_views import fields


def view(row):
    return fields(
        row,
        "id email display_name profile_type company_id branch_id status "
        "failure_code expires_at accepted_at created_at",
    )


def validate_scope(db, company_id, branch_id, profile_type):
    company = db.get(Company, company_id)
    if not company or not company.is_active or company.company_type != profile_type:
        raise HTTPException(422, "Empresa ativa e perfil compatível são obrigatórios.")
    if branch_id:
        branch = db.get(Branch, branch_id)
        if not branch or branch.company_id != company_id or not branch.is_active:
            raise HTTPException(422, "Filial inválida para a empresa.")


def send_email(email: str, invitation_id: UUID) -> UUID:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_admin_key:
        raise HTTPException(
            503,
            "Envio não configurado. Configure a chave administrativa no backend.",
        )
    # Only a configured redirect is used; callers cannot supply an external URL.
    redirect = f"{settings.invitation_redirect_url}?invitation_id={invitation_id}"
    key = settings.supabase_admin_key.get_secret_value()
    headers = {"apikey": key}
    # Opaque secret keys are not JWTs. Only legacy keys use Bearer auth.
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    try:
        with httpx.Client(timeout=10, follow_redirects=False) as client:
            response = client.post(
                settings.supabase_url.rstrip("/") + "/auth/v1/invite",
                params={"redirect_to": redirect},
                headers=headers,
                json={"email": email},
            )
        if response.status_code == 429:
            raise HTTPException(
                429, "Limite de convites atingido. Aguarde antes de tentar novamente."
            )
        if response.is_error:
            raise HTTPException(
                502,
                "Convite recusado. Verifique SMTP, destinatário e conta existente.",
            )
        body = response.json()
        # Supabase /invite returns the Auth user, not a client-controlled identity.
        return UUID(body["id"])
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(
            503,
            "Envio não confirmado. Consulte o Supabase antes de reenviar.",
        ) from None


def create(db: Session, actor: UserProfile, body: InvitationInput):
    settings = get_settings()
    if not settings.supabase_admin_key:
        raise HTTPException(503, "Envio de convites não configurado no backend.")
    validate_scope(db, body.company_id, body.branch_id, body.profile_type)
    if db.scalar(
        select(UserProfile.id).where(func.lower(UserProfile.email) == body.email)
    ):
        raise HTTPException(
            409, "Usuário já cadastrado. Utilize a manutenção de vínculos."
        )
    row = AccountInvitation(
        **body.model_dump(),
        created_by=actor.id,
        expires_at=datetime.now(UTC) + timedelta(hours=24),
    )
    db.add(row)
    commit(
        db
    )  # Reserve email before external I/O; concurrent invites cannot grant twice.
    try:
        subject = send_email(row.email, row.id)
        db.refresh(row, with_for_update=True)
        if row.status != "PENDING":
            raise HTTPException(409, "Convite revogado durante o envio.")
        row.auth_user_id = subject
        row.status = "SENT"
        log(db, actor, "ACCOUNT_INVITATION_SENT", row, row.company_id)
    except HTTPException as exc:
        db.refresh(row, with_for_update=True)
        if row.status == "PENDING":
            row.status = "FAILED"
        row.failure_code = f"PROVIDER_{exc.status_code}"
        log(db, actor, "ACCOUNT_INVITATION_FAILED", row, row.company_id)
        commit(db)
        raise
    commit(db)
    return view(row)


def revoke(db: Session, actor: UserProfile, invitation_id: UUID):
    row = db.scalar(
        select(AccountInvitation)
        .where(AccountInvitation.id == invitation_id)
        .with_for_update()
    )
    if not row:
        raise HTTPException(404, "Convite não encontrado.")
    if row.status == "ACCEPTED":
        raise HTTPException(409, "Conta já ativada. Utilize a manutenção de usuários.")
    row.status = "REVOKED"
    log(db, actor, "ACCOUNT_INVITATION_REVOKED", row, row.company_id)
    commit(db)
    return view(row)


def accept(db: Session, auth_user_id: UUID, invitation_id: UUID):
    row = db.scalar(
        select(AccountInvitation)
        .where(AccountInvitation.id == invitation_id)
        .with_for_update()
    )
    if not row or row.auth_user_id != auth_user_id:
        raise HTTPException(403, "Convite não pertence à identidade autenticada.")
    if row.status == "ACCEPTED":
        return {"status": "ACCEPTED"}
    if row.status != "SENT" or row.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
        raise HTTPException(
            409, "Convite expirado, revogado ou não enviado. Contate o administrador."
        )
    validate_scope(db, row.company_id, row.branch_id, row.profile_type)
    if db.scalar(
        select(UserProfile.id).where(
            (UserProfile.auth_user_id == auth_user_id)
            | (func.lower(UserProfile.email) == row.email)
        )
    ):
        raise HTTPException(
            409, "Identidade já cadastrada. Utilize a manutenção de vínculos."
        )
    profile = UserProfile(
        auth_user_id=auth_user_id,
        email=row.email,
        display_name=row.display_name,
        profile_type=row.profile_type,
        is_active=True,
    )
    db.add(profile)
    db.flush()
    db.add(
        CompanyMembership(
            user_profile_id=profile.id,
            company_id=row.company_id,
            branch_id=row.branch_id,
            is_active=True,
        )
    )
    row.status = "ACCEPTED"
    row.accepted_at = datetime.now(UTC)
    log(db, profile, "ACCOUNT_INVITATION_ACCEPTED", row, row.company_id)
    commit(db)
    return {"status": "ACCEPTED"}


def preview(db: Session, auth_user_id: UUID, invitation_id: UUID):
    row = db.get(AccountInvitation, invitation_id)
    if not row or row.auth_user_id != auth_user_id:
        raise HTTPException(403, "Convite não pertence à identidade autenticada.")
    if row.status != "SENT" or row.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
        raise HTTPException(409, "Convite não está disponível para aceitação.")
    validate_scope(db, row.company_id, row.branch_id, row.profile_type)
    return {"display_name": row.display_name, "profile_type": row.profile_type}
