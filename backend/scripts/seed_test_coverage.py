"""Populate simulated national coverage without changing declared coverage."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_engine
from app.models.administration import CompanyDetails
from app.models.company import Company

STATES = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split()


def main():
    if get_settings().app_env.lower() != "development":
        raise RuntimeError("A carga de teste só pode ser executada em desenvolvimento.")
    with Session(get_engine()) as db:
        companies = db.scalars(select(Company).where(Company.company_type == "CARRIER", Company.is_active.is_(True))).all()
        for company in companies:
            details = db.get(CompanyDetails, company.id)
            if details is None:
                details = CompanyDetails(company_id=company.id)
                db.add(details)
            details.test_coverage_states = STATES.copy()
        db.commit()
        print(f"Cobertura simulada cadastrada para {len(companies)} transportadoras.")


if __name__ == "__main__":
    main()
