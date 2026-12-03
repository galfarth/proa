from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models.administration import ActivityLog, CompanyDetails, CompanyVehicleType
from app.models.commercial_code import allocate_catalog_code
from app.models.company import Branch, Company, CompanyMembership
from app.models.master_data import VehicleType
from app.models.user_profile import ProfileType, UserProfile
from app.services.master_data import scoped_members
from app.services.quotation import commit
from app.services.quotation_views import fields
from app.services.sorting import ordering


def log(db, profile, event, row, company_id=None):
    db.add(
        ActivityLog(
            actor_id=profile.id,
            company_id=company_id,
            event=event,
            resource_type=row.__tablename__,
            resource_id=row.id,
            summary="Alteração confirmada na API.",
        )
    )


def company_access(db, profile, company_id):
    if profile.profile_type != ProfileType.ADMIN:
        scoped_members(db, profile, company_id)
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(404, "Empresa não encontrada.")
    return company


def company_view(db, profile, company_id):
    company = company_access(db, profile, company_id)
    result = fields(
        company, "id code legal_name trade_name tax_id company_type is_active"
    )
    details = db.get(CompanyDetails, company_id)
    result["details"] = (
        fields(
            details,
            " ".join(
                c.name
                for c in CompanyDetails.__table__.columns
                if c.name != "company_id"
            ),
        )
        if details
        else {}
    )
    query = select(Branch).where(Branch.company_id == company_id)
    if profile.profile_type != ProfileType.ADMIN:
        members = scoped_members(db, profile, company_id)
        if all(m.branch_id is not None for m in members):
            query = query.where(Branch.id.in_([m.branch_id for m in members]))
    result["branches"] = [
        fields(r, "id code name tax_id city state is_active")
        for r in db.scalars(query.order_by(Branch.name))
    ]
    result["vehicle_types"] = [
        fields(r, "id code name is_active")
        for r in db.scalars(
            select(VehicleType)
            .join(
                CompanyVehicleType, CompanyVehicleType.vehicle_type_id == VehicleType.id
            )
            .where(CompanyVehicleType.company_id == company_id)
        )
    ]
    return result


def save_details(db, profile, company_id, payload):
    company = company_access(db, profile, company_id)
    if profile.profile_type not in {ProfileType.CARRIER, ProfileType.ADMIN}:
        raise HTTPException(403, "Perfil sem manutenção empresarial.")
    requested = set(payload.vehicle_type_ids)
    active = set(
        db.scalars(
            select(VehicleType.id).where(
                VehicleType.id.in_(requested), VehicleType.is_active.is_(True)
            )
        )
    )
    existing = set(
        db.scalars(
            select(CompanyVehicleType.vehicle_type_id).where(
                CompanyVehicleType.company_id == company_id
            )
        )
    )
    if not requested.issubset(active | existing):
        raise HTTPException(422, "Tipo de veículo inválido ou inativo.")
    row = db.get(CompanyDetails, company_id)
    if row is None:
        row = CompanyDetails(company_id=company_id)
        db.add(row)
    for key, value in payload.model_dump(exclude={"vehicle_type_ids"}).items():
        setattr(row, key, value)
    db.execute(
        delete(CompanyVehicleType).where(CompanyVehicleType.company_id == company_id)
    )
    db.add_all(
        CompanyVehicleType(company_id=company_id, vehicle_type_id=v) for v in requested
    )
    log(db, profile, "COMPANY_DETAILS_UPDATED", company, company_id)
    commit(db)
    return company_view(db, profile, company_id)


def save_company(db, profile, payload, company_id=None):
    row = db.get(Company, company_id) if company_id else Company()
    if row is None:
        raise HTTPException(404, "Empresa não encontrada.")
    if company_id and row.company_type != payload.company_type:
        raise HTTPException(409, "Tipo da empresa é imutável após cadastro.")
    for key, value in payload.model_dump().items():
        setattr(row, key, value)
    db.add(row)
    flush(db)
    log(
        db, profile, "COMPANY_UPDATED" if company_id else "COMPANY_CREATED", row, row.id
    )
    commit(db)
    return company_view(db, profile, row.id)


def save_branch(db, profile, company_id, payload, branch_id=None):
    company_access(db, profile, company_id)
    row = db.get(Branch, branch_id) if branch_id else Branch(company_id=company_id)
    if row is None or row.company_id != company_id:
        raise HTTPException(404, "Filial não encontrada.")
    values = payload.model_dump(exclude_unset=branch_id is not None)
    if (
        row is not None
        and branch_id
        and "code" in values
        and values["code"] != row.code
    ):
        raise HTTPException(409, "O código da filial é permanente.")
    values.pop("code", None)
    if branch_id is None:
        row.code = allocate_catalog_code(db.connection(), "FIL", str(company_id))
    for key, value in values.items():
        setattr(row, key, value)
    db.add(row)
    flush(db)
    log(db, profile, "BRANCH_UPDATED", row, company_id)
    commit(db)
    return fields(row, "id code name tax_id city state is_active")


USER_COLUMNS = {
    "name": UserProfile.display_name,
    "email": UserProfile.email,
    "profile": UserProfile.profile_type,
    "status": UserProfile.is_active,
}


def users(db, q="", page=1, sort=""):
    query = select(UserProfile)
    if q:
        query = query.where(
            UserProfile.display_name.icontains(q, autoescape=True)
            | UserProfile.email.icontains(q, autoescape=True)
        )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    return {
        "items": [
            fields(r, "id display_name email profile_type is_active")
            for r in db.scalars(
                query.order_by(
                    *ordering(
                        sort, USER_COLUMNS, UserProfile.display_name, UserProfile.id
                    )
                )
                .offset((page - 1) * 20)
                .limit(20)
            )
        ],
        "total": total,
    }


def save_user(db, profile, user_id, payload):
    row = db.scalar(
        select(UserProfile).where(UserProfile.id == user_id).with_for_update()
    )
    if row is None:
        raise HTTPException(404, "Usuário não encontrado.")
    if not payload.is_active and row.id == profile.id:
        raise HTTPException(409, "Não é possível bloquear sua própria conta.")
    if not payload.is_active and row.profile_type == ProfileType.ADMIN:
        admins = db.scalars(
            select(UserProfile)
            .where(
                UserProfile.profile_type == ProfileType.ADMIN,
                UserProfile.is_active.is_(True),
            )
            .with_for_update()
        ).all()
        if len(admins) <= 1:
            raise HTTPException(409, "Preserve pelo menos um administrador ativo.")
    row.display_name = payload.display_name
    row.is_active = payload.is_active
    log(db, profile, "USER_UPDATED", row)
    commit(db)
    return fields(row, "id display_name email profile_type is_active")


def save_membership(db, profile, user_id, payload):
    user = db.get(UserProfile, user_id)
    company = db.get(Company, payload.company_id)
    if not user or not company or company.company_type != user.profile_type.value:
        raise HTTPException(422, "Empresa incompatível com o perfil operacional.")
    if payload.branch_id:
        branch = db.get(Branch, payload.branch_id)
        if not branch or branch.company_id != company.id:
            raise HTTPException(422, "Filial incompatível com a empresa.")
    row = db.scalar(
        select(CompanyMembership).where(
            CompanyMembership.user_profile_id == user_id,
            CompanyMembership.company_id == company.id,
            CompanyMembership.branch_id == payload.branch_id,
        )
    )
    if row is None:
        row = CompanyMembership(
            user_profile_id=user_id, company_id=company.id, branch_id=payload.branch_id
        )
        db.add(row)
    row.is_active = payload.is_active
    flush(db)
    log(db, profile, "MEMBERSHIP_UPDATED", row, company.id)
    commit(db)
    return fields(row, "id company_id branch_id is_active")


def flush(db):
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Registro duplicado ou vínculo inválido.") from None
