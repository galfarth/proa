# PROA — Technical Architecture

# 1. Overall architecture

The initial PROA architecture will use:

Frontend:
React + TypeScript + Vite

Backend:
Python + FastAPI

Database:
PostgreSQL

Primary managed infrastructure:
Supabase for PostgreSQL, authentication (Supabase Auth), and Storage.

FastAPI remains the application backend. Domain operations involving business
rules, authorization, auditing, or consistency must pass through the FastAPI
API. The frontend must not implement or bypass critical business rules through
direct Supabase access.

Supabase Auth handles identity and sessions; FastAPI validates the session and
enforces company, branch, profile, and permission boundaries for domain actions.
Domain-related Storage operations must follow the same API authorization
boundary. Privileged Supabase credentials belong only on the server.

Predictive analysis:
Python + pandas + scikit-learn

---

# 2. Repository structure

Recommended structure:

PROA/
├── AGENTS.md
├── README.md
├── docs/
├── frontend/
└── backend/

---

# 3. Frontend structure

Recommended structure:

frontend/
├── src/
│ ├── assets/
│ ├── components/
│ │ ├── ui/
│ │ ├── forms/
│ │ ├── tables/
│ │ └── feedback/
│ ├── layouts/
│ ├── features/
│ │ ├── auth/
│ │ ├── dashboard/
│ │ ├── demands/
│ │ ├── bids/
│ │ ├── proposals/
│ │ ├── contracts/
│ │ ├── ctes/
│ │ ├── invoices/
│ │ ├── audits/
│ │ ├── issues/
│ │ ├── carriers/
│ │ ├── intelligence/
│ │ └── admin/
│ ├── hooks/
│ ├── routes/
│ ├── services/
│ ├── types/
│ ├── utils/
│ ├── App.tsx
│ └── main.tsx
└── package.json

Avoid putting all feature logic in `pages/`.

Prefer feature-level organization for larger modules.

---

# 4. Backend structure

Recommended structure:

backend/
├── app/
│ ├── api/
│ │ ├── routes/
│ │ └── dependencies/
│ ├── core/
│ ├── models/
│ ├── schemas/
│ ├── repositories/
│ ├── services/
│ ├── ml/
│ │ ├── preprocessing.py
│ │ ├── train.py
│ │ ├── predict.py
│ │ └── evaluation.py
│ ├── db/
│ └── main.py
├── tests/
└── requirements.txt

---

# 5. Suggested main database entities

Initial entity list:

- users
- roles
- permissions
- user_roles
- companies
- branches
- company_users
- carriers
- carrier_branches
- demands
- bids
- bid_carriers
- proposals
- contracts
- ctes
- invoices
- invoice_ctes
- audits
- audit_items
- issues
- notifications
- activity_logs

This is an initial model and may evolve during implementation.

---

# 6. Key relationships

Company:
1 → N Branches

Company:
N ↔ N Users

Demand:
1 → N Bids (a demand may initially have zero Bids).
Each Bid belongs to exactly one Demand through a required `demand_id` foreign
key. Multiple Bids support new quotation rounds, reopening, republication, and
future division of a transportation need.

Bid:
N ↔ N Carriers

Bid:
1 → N Proposals

Proposal:
N → 1 Carrier

Selected Proposal:
creates/references Contract

Contract:
1 → N CT-es

Invoice:
1 → N CT-es from the business perspective.
A CT-e may have no invoice or belong to at most one active invoice.
Keep `invoice_ctes` for flexibility and traceability, with required foreign keys
`invoice_id` and `cte_id`, and a database `UNIQUE (cte_id)` constraint.
Do not replace this constraint with uniqueness on the pair alone.

The database constraint prevents duplicate associations even under concurrent
requests. FastAPI must also validate and change associations transactionally.
Since uniqueness applies to the entire relationship table, historical links
cannot accumulate there for the same CT-e. Any future cancellation or
reassociation workflow must preserve history in an audit trail while maintaining
at most one current relationship row. The exact lifecycle rules remain to be
defined before implementing that workflow; cancellation must not silently
authorize rebilling.

Invoice:
1 → N Audits or audit history

Audit:
may create N Issues

---

# 7. Authentication

Adopt Supabase Auth for authentication.

The frontend may use Supabase Auth for authentication and session management.
Authenticated domain requests must go through FastAPI, which validates tokens
and enforces authorization. Authentication does not replace domain permissions.

The frontend must not store raw passwords.

Session/user information should include enough information to determine:

- user;
- company;
- branch;
- profile/role;
- permissions.

---

# 8. API

Suggested API prefix:

`/api/v1`

Possible endpoints:

GET /api/v1/demands
POST /api/v1/demands
GET /api/v1/demands/{id}

GET /api/v1/bids
POST /api/v1/bids/{id}/publish

GET /api/v1/bids/{id}/proposals
POST /api/v1/bids/{id}/proposals

POST /api/v1/proposals/{id}/select

GET /api/v1/contracts
GET /api/v1/ctes
GET /api/v1/invoices
GET /api/v1/audits
GET /api/v1/issues

POST /api/v1/predictions/freight

The exact endpoint set should evolve with actual implementation.

---

# 9. Data fetching

Keep HTTP/API logic outside visual components.

Frontend UI components should not contain duplicated `fetch()` calls.

Use a centralized API client.

A server-state library such as TanStack Query may be introduced.

---

# 10. Forms

Use typed form models.

Validation should exist:

- client-side for user feedback;
- backend-side for actual security/data integrity.

Backend validation is authoritative.

---

# 11. Dates

Store timestamps using an appropriate database timezone-aware format.

Format them for Brazilian users in the UI.

Do not permanently store formatted strings such as:

`18/09/2026`

as database date fields.

---

# 12. Money

Do not use floating-point arithmetic carelessly for financial values.

Prefer database numeric/decimal fields.

Format currency in the frontend as BRL when applicable.

---

# 13. Freight quantity

Represent quantity/volume with explicit units.

Do not assume every operation is tons without storing/knowing the unit.

---

# 14. Prediction architecture

Prediction endpoint example:

POST `/api/v1/predictions/freight`

Request example:

```json
{
  "origin": "São Francisco do Sul/SC",
  "destination": "Campo Verde/MT",
  "product": "KCL",
  "volume": 96,
  "vehicle_type": "carreta",
  "date": "2026-09-18"
}
```
