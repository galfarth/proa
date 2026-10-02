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
- company_memberships
- user_profiles
- locations
- products
- packagings
- units
- vehicle_types
- routes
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

Implemented before Phase 2C: `user_profiles`, `companies`, `branches`,
`company_memberships`, `demands`, `bids`, `bid_carriers` and `proposals`
(Alembic revision `20260924_0003`). Carriers use `companies.company_type =
CARRIER` and `branches`; no duplicate carrier organization tables are needed.
Role/permission tables in the list remain planned, not a Phase 2C requirement.

Phase 2C adds private company catalogs `locations`, `products`, `packagings`,
`routes` and controlled global catalogs `units`, `vehicle_types`. Use UUIDs,
active flags, timestamps, authorship on private entries and unique company/code
pairs. Route endpoints and product packaging defaults use company-aware FKs.
New nullable Demand FKs preserve migration compatibility: origin/destination
locations, product, packaging, unit, vehicle type and route. Proposal vehicle
type is also a nullable FK. Preserve the existing text columns as historical
compatibility data. New writes resolve IDs in the API; do not trust client labels.
Validate tenant scope and route/endpoints in FastAPI and database constraints.
Never rewrite applied Alembic revisions or cascade-delete operational history.

---

# 6. Key relationships

Company:
1 → N Branches

Company:
N ↔ N Users

Membership links a user profile to a company and optionally a branch. Private
catalogs belong to a company; all its authorized memberships can read that
catalog. SHIPPER memberships maintain private catalogs, while ADMIN maintains
global units/vehicle types. Carrier lookup projections expose only catalog
entries referenced by their authorized opportunities/proposals.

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

Phase 2C introduces `OrganizationContext` shared by AppLayout and features.
The active company/branch is selected from `/me/memberships`; one option can
be selected automatically. Session and organization changes invalidate private
query data. Query keys include identity, company, relevant branch and filters.
Searchable catalog selects use IDs, debounced paginated API queries, explicit
selected-ID hydration and the same forms/services for quick-create.
Use specific forms for each resource with shared table, drawer and feedback
components; do not make a universal business-rules form.

Master Data API resources under `/api/v1`: `/locations`, `/products`,
`/packagings`, `/units`, `/vehicle-types`, `/routes`. Each provides collection,
detail, POST and PATCH, including `is_active`, without normal DELETE flows.
Collections support search, pagination, active status and authorized company
scope. All critical operations remain behind FastAPI. ADMIN uses the shared
AppLayout at `/admin` (units) and `/admin/vehicle-types`, protected by its role.
Global maintenance omits company_id and does not require an active company.
Shared catalog forms preserve immutable unit semantics on edit.

Quantity formatting is presentation-only: Decimal strings such as `96.000`
render as `96`, and `96.250` as `96,25` in pt-BR. Operational quantities remain
Numeric(14,3); inputs and API payloads retain their original decimal values.

Native dashboard direction: React filters → FastAPI aggregated endpoints →
PostgreSQL aggregates → Apache ECharts. Phase 2C prepares organizational scope
and normalized dimensions but does not install ECharts or build an analytical
module. Future DTOs carry metrics/series/units/applied filters/freshness, not chart
library options. Aggregate at the correct entity grain, preserve mixed-unit
semantics and isolate all caches by authorization scope. Existing real metrics
and explicitly labeled demonstration metrics remain distinct.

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

## Phase 2C.1 — optional public lookups

Authenticated `/integrations/postal-code/{cep}` and `/integrations/cnpj/{cnpj}`
route through `app/integrations/` provider adapters, bounded process-local cache,
coalescing and rate budgets. React never calls public providers directly.
Lookup endpoints never mutate company or operational data; public responses
are allowlisted and editable suggestions. See [Smart Forms](SMART_FORMS.md)
for TTLs, fallback, failure behavior and multi-worker limits. No schema change.


## Phase 2D — proposal comparison and selection

`20261002_0005` adds `bid_selections` with JSONB decision snapshot, actor FKs,
reversal metadata, timestamps and indexed references. A single composite FK
`(proposal_id, bid_id) → proposals(id, bid_id)` uses `uq_proposal_id_bid`;
there is no duplicate simple proposal FK. Partial UNIQUE
`uq_bid_selection_active (bid_id) WHERE reversed_at IS NULL` enforces one
active decision. Existing models use explicit queries rather than ORM
relationships; metadata creation and mapper configuration are tested.

API-only table access: RLS enabled, anon/authenticated grants revoked.
SHIPPER routes reuse company/branch authorization and lock Demand then Bid
before mutation; proposal submission also locks Bid. State updates and snapshot
commit atomically. A second active selection returns 409. Downgrade refuses to
remove existing decision history or states unsupported by the previous schema.

Endpoints under `/api/v1`:

- `GET /bids/{id}/comparison`: Decimal-derived differences, lowest price,
  objective indicators and eligibility; no recommended winner.
- `GET /bids/{id}/selection`: active decision, retained history and reversal flag.
- `POST /proposals/{id}/select`: `bid_id` and nonblank `justification` required.
- `POST /bids/{id}/selection/reverse`: nonblank `reason` required.

All four require SHIPPER; CARRIER result remains in `/me/proposals` without
internal decision fields. UI compares 2–4 proposals using existing cards/table,
confirms selection in a dialog and exposes reversal/history on demand detail.
Contracts are not implemented. The reversal guard blocks an existing contract
referencing `bid_selection_id` and fails closed if a future contracts table
lacks that link. Future contract creation must acquire the same Bid lock.

## Sprint B — Contracts

Migration `20261002_0007`: `contracts`, UNIQUE bid_selection_id/contract_number,
FKs da cadeia operacional, valores Numeric, snapshot JSONB, RLS e grants restritos.
`POST /selections/{id}/contract` serializa pelo mesmo lock de Bid usado na seleção.
`GET /contracts`, `GET/PATCH /contracts/{id}`, `POST /contracts/{id}/activate`
e `/cancel`; acesso por membership de empresa/filial nos dois perfis.
O guard de reversão agora consulta a tabela Contract real, sem reflexão hipotética.

### CT-es — bloco C
Tabela `ctes` (0008), FKs para contrato/empresas/locais/ator, Numeric para frete e volume, UNIQUE access_key. GET `/ctes`, GET `/ctes/{id}`, POST `/ctes` (SHIPPER); isolamento por membership do contrato, atualização de saldo na mesma transação. RLS ativo, acesso direto anon/authenticated revogado.
