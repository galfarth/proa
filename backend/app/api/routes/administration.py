from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, text

from app.api.dependencies.auth import get_auth_user_id, require_profile_types
from app.api.routes.quotation import DB, Current, no_cache
from app.core.config import get_settings
from app.models.administration import ActivityLog
from app.models.company import Company, CompanyMembership
from app.models.user_profile import ProfileType, UserProfile
from app.schemas.administration import (
    BranchInput,
    CompanyDetailsInput,
    CompanyInput,
    MembershipInput,
    ProfilePatch,
    UserPatch,
)
from app.schemas.invitation import InvitationInput
from app.services import administration as service
from app.services.quotation import commit
from app.services.quotation_views import fields
from app.services.sorting import ordering

Admin = Annotated[UserProfile, Depends(require_profile_types(ProfileType.ADMIN))]
Sort = Annotated[str, Query(max_length=40)]
router = APIRouter(tags=["administration"], dependencies=[Depends(no_cache)])


@router.get("/companies/{company_id}")
def company(company_id: UUID, db: DB, profile: Current):
    return service.company_view(db, profile, company_id)


@router.put("/companies/{company_id}/details")
def details(company_id: UUID, body: CompanyDetailsInput, db: DB, profile: Current):
    return service.save_details(db, profile, company_id, body)


@router.get("/admin/companies")
def companies(
    db: DB,
    profile: Admin,
    q: str = Query("", max_length=200),
    page: int = Query(1, ge=1),
    sort: Sort = "",
):
    columns = {
        "name": Company.trade_name,
        "type": Company.company_type,
        "tax_id": Company.tax_id,
        "status": Company.is_active,
    }
    query = select(Company)
    if q:
        query = query.where(
            Company.code.icontains(q, autoescape=True)
            | Company.trade_name.icontains(q, autoescape=True)
            | Company.legal_name.icontains(q, autoescape=True)
        )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    return {
        "items": [
            fields(r, "id code legal_name trade_name tax_id company_type is_active")
            for r in db.scalars(
                query.order_by(*ordering(sort, columns, Company.trade_name, Company.id))
                .offset((page - 1) * 20)
                .limit(20)
            )
        ],
        "total": total,
    }


@router.post("/admin/companies", status_code=201)
def create_company(body: CompanyInput, db: DB, profile: Admin):
    return service.save_company(db, profile, body)


@router.put("/admin/companies/{company_id}")
def update_company(company_id: UUID, body: CompanyInput, db: DB, profile: Admin):
    return service.save_company(db, profile, body, company_id)


@router.post("/admin/companies/{company_id}/branches", status_code=201)
def create_branch(company_id: UUID, body: BranchInput, db: DB, profile: Admin):
    return service.save_branch(db, profile, company_id, body)


@router.put("/admin/companies/{company_id}/branches/{branch_id}")
def update_branch(
    company_id: UUID, branch_id: UUID, body: BranchInput, db: DB, profile: Admin
):
    return service.save_branch(db, profile, company_id, body, branch_id)


@router.get("/admin/users")
def users(
    db: DB,
    profile: Admin,
    q: str = Query("", max_length=200),
    page: int = Query(1, ge=1),
    sort: Sort = "",
):
    return service.users(db, q, page, sort)


@router.put("/admin/users/{user_id}")
def user(user_id: UUID, body: UserPatch, db: DB, profile: Admin):
    return service.save_user(db, profile, user_id, body)


@router.get("/admin/users/{user_id}/memberships")
def memberships(user_id: UUID, db: DB, profile: Admin):
    return [
        fields(r, "id company_id branch_id is_active")
        for r in db.scalars(
            select(CompanyMembership).where(
                CompanyMembership.user_profile_id == user_id
            )
        )
    ]


@router.post("/admin/users/{user_id}/memberships")
def membership(user_id: UUID, body: MembershipInput, db: DB, profile: Admin):
    return service.save_membership(db, profile, user_id, body)


@router.patch("/me/profile")
def edit_profile(body: ProfilePatch, db: DB, profile: Current):
    profile.display_name = body.display_name
    service.log(db, profile, "PROFILE_UPDATED", profile)
    commit(db)
    return fields(profile, "id display_name email profile_type is_active")


@router.get("/admin/logs")
def logs(
    db: DB,
    profile: Admin,
    event: str = Query("", max_length=80),
    page: int = Query(1, ge=1),
    sort: Sort = "",
):
    columns = {
        "created": ActivityLog.created_at,
        "event": ActivityLog.event,
        "resource": ActivityLog.resource_type,
        "summary": ActivityLog.summary,
    }
    query = select(ActivityLog)
    if event:
        query = query.where(ActivityLog.event.icontains(event, autoescape=True))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    return {
        "items": [
            fields(
                r,
                "id actor_id company_id event resource_type "
                "resource_id summary created_at",
            )
            for r in db.scalars(
                query.order_by(
                    *ordering(
                        sort, columns, ActivityLog.created_at.desc(), ActivityLog.id
                    )
                )
                .offset((page - 1) * 20)
                .limit(20)
            )
        ],
        "total": total,
    }


@router.get("/admin/integrations")
def integrations(db: DB, profile: Admin):
    settings = get_settings()
    database_ok = db.scalar(text("SELECT 1")) == 1
    return {
        "items": [
            {
                "name": "PostgreSQL",
                "status": "Operacional" if database_ok else "Indisponível",
            },
            {
                "name": "Supabase Auth",
                "status": "Configurado" if settings.supabase_url else "Não configurado",
            },
            {
                "name": "Convites de contas",
                "status": "Configurado; validar entrega SMTP"
                if settings.supabase_admin_key
                else "Chave administrativa ausente",
            },
            {"name": "CEP • BrasilAPI / ViaCEP", "status": "Disponível com fallback"},
            {"name": "CNPJ • BrasilAPI", "status": "Disponível sob consulta"},
            {"name": "Importação XML CT-e", "status": "Disponível"},
            {
                "name": "Caixa IMAP",
                "status": "Configurada"
                if settings.cte_email_accounts
                else "Não configurada",
            },
            {
                "name": "ANTT SUROC 22/2026",
                "status": "Coeficientes versionados • 30/09/2026",
            },
        ]
    }


@router.get("/admin/permissions")
def permissions(profile: Admin):
    return {
        "items": [
            {
                "profile": "SHIPPER",
                "access": (
                    "Demanda, Bid, seleção, contratos, auditoria, pendências "
                    "e inteligência da própria operação."
                ),
            },
            {
                "profile": "CARRIER",
                "access": (
                    "Oportunidades convidadas, propostas próprias, contratos, "
                    "documentos, cobranças e pendências pertinentes."
                ),
            },
            {
                "profile": "ADMIN",
                "access": (
                    "Usuários, vínculos, empresas, catálogos globais, "
                    "integrações e logs."
                ),
            },
        ],
        "editable": False,
    }


@router.get("/admin/analytics")
def administrative_analytics(db: DB, profile: Admin):
    from app.services.admin_analytics import summary

    return summary(db)


@router.get("/admin/invitations")
def invitations_list(
    db: DB, profile: Admin, page: int = Query(1, ge=1), sort: Sort = ""
):
    from app.models.invitation import AccountInvitation
    from app.services.invitations import view

    columns = {
        "name": AccountInvitation.display_name,
        "email": AccountInvitation.email,
        "status": AccountInvitation.status,
    }
    query = select(AccountInvitation).order_by(
        *ordering(
            sort, columns, AccountInvitation.created_at.desc(), AccountInvitation.id
        )
    )
    return {
        "items": [
            view(row) for row in db.scalars(query.offset((page - 1) * 20).limit(20))
        ],
        "total": db.scalar(select(func.count()).select_from(AccountInvitation)),
    }


@router.post("/admin/invitations", status_code=201)
def invite_account(body: InvitationInput, db: DB, profile: Admin):
    from app.services.invitations import create

    return create(db, profile, body)


@router.post("/admin/invitations/{invitation_id}/revoke")
def revoke_invitation(invitation_id: UUID, db: DB, profile: Admin):
    from app.services.invitations import revoke

    return revoke(db, profile, invitation_id)


@router.post("/auth/invitations/{invitation_id}/accept")
def accept_invitation(
    invitation_id: UUID,
    db: DB,
    auth_user_id: Annotated[UUID, Depends(get_auth_user_id)],
):
    from app.services.invitations import accept

    return accept(db, auth_user_id, invitation_id)


@router.get("/auth/invitations/{invitation_id}")
def preview_invitation(
    invitation_id: UUID,
    db: DB,
    auth_user_id: Annotated[UUID, Depends(get_auth_user_id)],
):
    from app.services.invitations import preview

    return preview(db, auth_user_id, invitation_id)
