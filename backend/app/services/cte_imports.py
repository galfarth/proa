import re
from datetime import UTC, date, datetime
from decimal import Decimal
from hashlib import sha256

from fastapi import HTTPException
from sqlalchemy import select

from app.importing.cte_xml import parse_cte
from app.models.company import Branch, Company
from app.models.contract import Contract
from app.models.cte import Cte
from app.models.cte_import import CteImport
from app.models.invoice import InvoiceCte
from app.repositories.quotation import memberships, tenant_condition
from app.schemas.cte import CteInput
from app.services import ctes
from app.services.audit_checks import normalized
from app.services.contracts import owned_contract, route_reference, scoped_query
from app.services.generated_ctes import replaceable
from app.services.quotation import commit


def query(db, profile):
    if profile.profile_type.value != "CARRIER":
        raise HTTPException(403, "Somente Transportadora importa documentos.")
    return select(CteImport).where(
        tenant_condition(
            memberships(db, profile),
            CteImport.carrier_company_id,
            CteImport.carrier_branch_id,
        )
    )


def tax(value):
    return re.sub(r"\D", "", value or "")


def view(row):
    return dict(
        id=row.id,
        filename=row.filename,
        source=row.source,
        status=row.status,
        error=row.error,
        parsed=row.parsed,
        cte_id=row.cte_id,
        created_at=row.created_at,
    )


class CteImportService:
    def __init__(self, db, profile):
        self.db, self.profile = db, profile
        query(db, profile)

    def ingest(self, company_id, branch_id, filename, xml, source="UPLOAD"):
        db = self.db
        member = any(
            m.company_id == company_id
            and (m.branch_id is None or m.branch_id == branch_id)
            for m in memberships(db, self.profile)
        )
        branch = db.get(Branch, branch_id)
        if (
            not member
            or not branch
            or branch.company_id != company_id
            or not branch.is_active
        ):
            raise HTTPException(403, "Empresa/filial não autorizada.")
        digest = sha256(xml.encode()).hexdigest()
        existing = db.scalar(
            select(CteImport).where(
                CteImport.carrier_company_id == company_id,
                CteImport.content_hash == digest,
            )
        )
        if existing:
            if existing.carrier_branch_id != branch_id:
                raise HTTPException(409, "XML já recebido em outra filial.")
            return existing
        row = CteImport(
            carrier_company_id=company_id,
            carrier_branch_id=branch_id,
            created_by=self.profile.id,
            filename=filename,
            xml=xml,
            content_hash=digest,
            source=source,
            parsed={},
        )
        try:
            parsed = parse_cte(xml)
            company = db.get(Company, company_id)
            if parsed["issuer_tax_id"] not in {tax(company.tax_id), tax(branch.tax_id)}:
                raise ValueError(
                    "Emitente do XML não pertence à Transportadora/filial selecionada."
                )
            row.parsed = parsed
            row.status = "PENDING_ASSOCIATION"
            row.error = "Selecione e confirme o contrato da operação."
            existing_cte = db.scalar(
                select(Cte).where(Cte.access_key == parsed["access_key"])
            )
            if existing_cte:
                row.status = "DUPLICATE"
                row.error = "Chave já importada."
        except ValueError as exc:
            row.status = "REJECTED"
            row.error = str(exc)
        db.add(row)
        commit(db)
        db.refresh(row)
        if row.status == "PENDING_ASSOCIATION":
            candidates = self.compatible_contracts(row)
            if len(candidates) == 1:
                try:
                    return self.associate(row.id, candidates[0].id)
                except HTTPException:
                    db.rollback()
                    db.refresh(row)
                    row.error = "Associação automática indisponível; revise o contrato."
                    commit(db)
        return row

    def compatible_contracts(self, row):
        p, db = row.parsed, self.db
        candidates = []
        replacement = (
            db.scalar(select(Cte).where(Cte.access_key == p.get("replaced_key")))
            if p.get("replaced_key")
            else None
        )
        for contract in db.scalars(
            scoped_query(db, self.profile).where(
                Contract.carrier_company_id == row.carrier_company_id,
                Contract.carrier_branch_id == row.carrier_branch_id,
                Contract.status.in_(["ACTIVE", "COMPLETED"]),
            )
        ):
            generated = [] if replacement else replaceable(db, contract.id)
            if contract.status == "COMPLETED" and not replacement and not generated:
                continue
            shipper, branch = (
                db.get(Company, contract.company_id),
                db.get(Branch, contract.branch_id),
            )
            remaining = contract.contracted_volume - contract.consumed_volume
            if replacement and replacement.contract_id == contract.id:
                remaining += replacement.volume
            remaining += sum((cte.volume for cte in generated), Decimal(0))
            if (
                p["taker_tax_id"] in {tax(shipper.tax_id), tax(branch.tax_id)}
                and contract.valid_from
                <= date.fromisoformat(p["issue_date"])
                <= contract.valid_until
                and Decimal(p["volume"]) <= remaining
                and contract.commercial_snapshot.get("unit") == "t"
                and all(
                    normalized(p[key])
                    == normalized(route_reference(contract.commercial_snapshot, key))
                    for key in ["origin", "destination"]
                )
            ):
                candidates.append(contract)
        return candidates

    def associate(self, identifier, contract_id):
        db = self.db
        row = db.scalar(
            query(db, self.profile).where(CteImport.id == identifier).with_for_update()
        )
        if not row:
            raise HTTPException(404, "Importação não encontrada.")
        existing = None
        if row.cte_id:
            existing = db.scalar(
                select(Cte).where(Cte.id == row.cte_id).with_for_update()
            )
            if existing.contract_id == contract_id:
                return row
            if db.scalar(
                select(InvoiceCte.cte_id).where(InvoiceCte.cte_id == row.cte_id)
            ):
                raise HTTPException(409, "Documento faturado não permite reassociação.")
            if existing.status != "REGISTERED":
                raise HTTPException(409, "Documento cancelado ou substituído.")
        if row.status not in {"PENDING_ASSOCIATION", "IMPORTED"}:
            raise HTTPException(409, "Importação não está disponível para associação.")
        contract = owned_contract(db, self.profile, contract_id)
        lock_ids = [contract.id] + ([existing.contract_id] if existing else [])
        db.scalars(
            select(Contract)
            .where(Contract.id.in_(lock_ids))
            .order_by(Contract.id)
            .with_for_update()
        ).all()
        db.refresh(contract)
        if (
            contract.carrier_company_id != row.carrier_company_id
            or contract.carrier_branch_id != row.carrier_branch_id
        ):
            raise HTTPException(422, "Contrato de outra Transportadora/filial.")
        p = row.parsed
        shipper = db.get(Company, contract.company_id)
        branch = db.get(Branch, contract.branch_id)
        if p["taker_tax_id"] not in {tax(shipper.tax_id), tax(branch.tax_id)}:
            raise HTTPException(
                422, "Tomador do XML não corresponde ao Embarcador do contrato."
            )
        if contract.commercial_snapshot.get("unit") != "t":
            raise HTTPException(422, "Unidade do XML incompatível com o contrato.")
        replacement = None
        if existing and p.get("replaced_key"):
            raise HTTPException(
                409,
                "Documento substituto exige revisão administrativa para reassociação.",
            )
        if p.get("replaced_key"):
            replacement = db.scalar(
                ctes.scoped_query(db, self.profile)
                .where(Cte.access_key == p["replaced_key"])
                .with_for_update()
            )
            if replacement is None or replacement.contract_id != contract.id:
                raise HTTPException(
                    409, "CT-e substituído não localizado neste contrato."
                )
            if db.scalar(
                select(InvoiceCte.cte_id).where(InvoiceCte.cte_id == replacement.id)
            ):
                raise HTTPException(
                    409, "CT-e substituído já faturado: revisão necessária."
                )
            if replacement.status != "REGISTERED":
                raise HTTPException(409, "CT-e já cancelado ou substituído.")
            contract.consumed_volume -= replacement.volume
            replacement.status = "SUBSTITUTED"
            if contract.status == "COMPLETED":
                contract.status = "ACTIVE"
        else:
            # The fiscal XML supersedes the CT-es PROA generated at activation,
            # one vehicle at a time, until its volume fits the contract.
            volume = Decimal(p["volume"])
            for generated in replaceable(db, contract.id):
                if contract.contracted_volume - contract.consumed_volume >= volume:
                    break
                contract.consumed_volume -= generated.volume
                generated.status = "SUBSTITUTED"
                if contract.status == "COMPLETED":
                    contract.status = "ACTIVE"
        if not existing and db.scalar(
            select(Cte.id).where(Cte.access_key == p["access_key"])
        ):
            raise HTTPException(409, "Chave de CT-e já importada.")
        payload = CteInput(
            contract_id=contract.id,
            **{
                k: p[k]
                for k in (
                    "access_key",
                    "number",
                    "series",
                    "issue_date",
                    "volume",
                    "freight_value",
                )
            },
        )
        if existing:
            ctes.validate_association(contract, payload)
            previous = db.get(Contract, existing.contract_id)
            previous.consumed_volume -= existing.volume
            if previous.status == "COMPLETED":
                previous.status = "ACTIVE"
            contract.consumed_volume += existing.volume
            if contract.consumed_volume == contract.contracted_volume:
                contract.status = "COMPLETED"
            history = list(p.get("association_history", []))
            history.append(
                {
                    "from_contract_id": str(previous.id),
                    "to_contract_id": str(contract.id),
                    "actor_id": str(self.profile.id),
                    "at": datetime.now(UTC).isoformat(),
                }
            )
            p = {**p, "association_history": history}
            row.parsed = p
            existing.contract_id = contract.id
            existing.shipper_company_id = contract.company_id
            existing.origin_location_id = contract.origin_location_id
            existing.destination_location_id = contract.destination_location_id
            document = existing
        else:
            document = ctes.create(db, self.profile, payload, persist=False)
        document.imported_data = p
        row.cte_id = document.id
        row.status = "IMPORTED"
        row.error = ""
        commit(db)
        return row
