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

New internal master-data codes use the `catalog_code_sequences` table and an
atomic dialect UPSERT in the same SQLAlchemy transaction as record creation.
The counter key is `(prefix, scope_key)`: private catalogs use the authorized
company UUID and global catalogs use `GLOBAL`. Codes are generated server-side,
are omitted from editable payloads and are immutable via PostgreSQL triggers.
The sequence table has RLS enabled and direct anon/authenticated privileges
revoked. Migration `602f9ebde364` backfills branch codes and reserves existing
generated-pattern suffixes without rewriting other legacy catalog codes.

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

## Importação, faturamento e proteção global — 03/10/2026

Correção do bloco C: POST `/ctes` deixa de cadastrar documentos para SHIPPER.
`CteImportService` é compartilhado pelo upload JSON de XMLs em lote e pelo
adaptador IMAP configurado por filial no servidor. O parser em
`app/importing/cte_xml.py` limita tamanho e rejeita DTD/entidades, verifica
estrutura necessária, chave, emitente, tomador e protocolo recebido. Não realiza
validação criptográfica nem consulta fiscal externa. CT-e 4.00 de carga com
massa identificável é o recorte suportado; XMLs incompatíveis têm erro explícito.

`cte_imports` guarda XML, hash, autoria, filial, origem e resultado. Documentos
pendentes ficam na caixa de importação; somente associação confirmada cria o
registro operacional `ctes` e consome saldo. Campos XML de rota são preservados
em `ctes.imported_data`, sem sobrescrevê-los com a rota contratada. Correções de
associação preservam histórico e são bloqueadas após faturamento.

`POST /invoices` e `PATCH /invoices/{id}` são CARRIER; o servidor calcula total
e numeração transacional (`invoice_sequences`). `request_id` único protege
repetição de criação. `/invoices/{id}/status` permite envio ou cancelamento de
rascunho. Consultas usam memberships de cada perfil; SHIPPER não vê DRAFT.
`company_id` existente significa Embarcador, sem coluna equivalente duplicada;
`carrier_company_id` e `carrier_branch_id` representam o emissor da cobrança.

`features/safety` centraliza ActionReviewDialog, SafetyProvider,
NavigationGuard e useUnsavedChangesGuard. O guard registra formulários por ID,
usa React Router useBlocker para SPA e beforeunload somente quando dirty.
Troca de contexto e logout consultam o mesmo provider. Dialog nativo fornece
modalidade/foco, ESC controlado e restauração de foco. Formulários só removem
proteção após persistência bem-sucedida; filtros ficam fora do mecanismo.

Configuração opcional server-only: `CTE_EMAIL_ACCOUNTS`, JSON por UUID de filial
com company_id, host IMAP TLS, username, password e folder. Sem configuração,
sincronização retorna indisponibilidade explícita. Lê até 20 mensagens recentes,
sem apagar nem marcar lidas; hashes evitam reimportação. Não substitui conector
com histórico incremental para caixas de alto volume. Não colocar credenciais
no frontend, documentação, Git ou logs.

## Auditorias — 04/10/2026

Migration `20261004_0012` acrescenta somente `audits` e `audit_items`, FKs,
índices, unicidade de request_id e evidência JSONB. Histórico 1:N por fatura;
RLS ativo e grants anon/authenticated revogados. Downgrade não descarta análises.
Motor determinístico em `services/audit_checks.py`; execução/aprovação em
`services/audits.py`. Sem regras fiscais externas ou integração de pagamento.

GET `/audits`, GET `/audits/{id}`, GET/POST `/invoices/{id}/audits` e
POST `/audits/{id}/approve` exigem SHIPPER e membership de empresa/filial.
Mutações serializam pelo lock da fatura. A listagem considera a última análise
por fatura, com agregados dos filtros sobre o mesmo conjunto; histórico é
consultado pela fatura. Impacto desconhecido permanece null, nunca zero.
React reutiliza shell, estados, filtros e ActionReviewDialog, com rotas
SHIPPER `/app/audits` e `/app/audits/:id` e entrada pela fatura enviada.

## Pendências e campos Material — entrega final

`MaterialField` centraliza outlined, rótulo permanente, estados e erros; os
adaptadores de campos existentes o reutilizam. `CurrencyField` mantém string
decimal no estado/API e BRL na apresentação. Erros estruturados 422 preservados.
Auditoria expõe DTO de remediação derivado do snapshot; evidências v2 acrescentam
situação do contrato e identidade contratada, sem modificar análises antigas.
`issues` referencia unicamente `audit_items`; `issue_events` registra ator,
mensagem e instante. API FastAPI impõe escopo e transições; não há operações
diretas do cliente no PostgreSQL. Migration 0013, RLS/grants restritos, DTOs
Pydantic e histórico sem exclusão. Limites.

## Visual 2 — apresentação compartilhada

Tokens PROA em `styles/tokens.css` e camada operacional em `visual-2.css`.
`PageHeader`, `ActiveFilters`, `Badge` e `ResourceState` são reutilizados pelos
adaptadores existentes. Menus mantêm rotas protegidas e omitem itens sem tela.
Dashboard consulta endpoints existentes, com escopo de empresa/filial e sem
fixtures visíveis. Distribuição usa counts da API; totais não são deduzidos de
páginas parciais. Nenhuma migration ou regra financeira mudou nesta etapa.

## Inteligência e loading — 08/10/2026

`domain/antt` contém JSON normativo versionado e cálculo Decimal puro.
`ml` separa schemas/preprocessing/training/evaluation/prediction; treino é CLI,
sem dataset gerado e sem ajuste de transformadores fora de TRAIN.
`services/prospecting.py` consulta histórico autorizado; `services/chat.py`
encaminha intents para serviços existentes. Sem SQL produzido por LLM.
Frontend usa componentes existentes e loading compartilhado; autenticação
mantém o mesmo AuthLayout/hero do login. Sem atraso artificial ou nova biblioteca.

## Administração e agregados finais

Migration 20261008_0014 adiciona company_details, company_vehicle_types e
activity_logs; FKs, chave composta de veículos, timestamps e índices de logs.
RLS habilitada e grants anon/authenticated revogados; acesso operacional via API.
GET/PUT companies/{id}/details, administração em /admin/{companies,users,logs,
integrations,permissions}, filiais e memberships subordinados, PATCH /me/profile.
Logs registram ator/recurso/evento, sem tokens, senhas ou payload externo bruto.
GET /dashboard/summary reutiliza os escopos autorizados dos módulos e agrega
contagens/Decimal, sem carregar listas completas no navegador.

## Regularização documental — 13/10/2026

Migration `20261009_0015` acrescenta `invoice_corrections`, FKs de fatura/atores,
snapshot JSONB, timestamps e índice UNIQUE parcial para correção ainda não
reenviada. RLS mantém acesso somente pela API. Não reescreve migrations anteriores.
`GET /invoices/{id}/corrections` respeita o escopo da fatura;
`POST /invoices/{id}/return-for-correction` exige SHIPPER, motivo e lock da fatura.
O envio fecha a correção na mesma transação da transição para SUBMITTED.
Histórico de auditoria e documentos fiscais permanecem preservados.

## Assistente contextual e OpenAI opcional

`services/chat.py` continua responsável por consultas autorizadas. Somente
UNKNOWN com use_ai explícito usa `services/chat_ai.py`, via HTTP backend para
Responses API, sem enviar resultados do banco. Modelo, timeout e limites ficam
em Settings; chave SecretStr. Não existem ferramentas de mutação/SQL para o LLM.
ChatPage é carregada sob demanda; ChatLauncher reutiliza a mesma conversa por
contexto. Retenção, proteção de custos e limitações em `INTELLIGENCE.md`.


## Códigos comerciais — 14/10/2026

`commercial_sequences` usa UPSERT/RETURNING transacional e bigint. Constraints UNIQUE e triggers PostgreSQL protegem unicidade e imutabilidade; faturas mantêm seu contador existente. Migrations 0016/0017 preservam UUIDs, relações e códigos legados. Consulte [CODES.md](CODES.md).


## Capacidades e frota — 15/10/2026

Capacidade comercial sem placa e veículo individual são entidades separadas.
Catálogos existentes preservados, implementos mantidos pelo ADMIN, FK composta
protege o vínculo à empresa. Regras, APIs e limites em [FLEET.md](FLEET.md).

### Analytics por período

`services/analytics.py` centraliza coortes financeiras autorizadas e delega
agregações operacionais a `analytics_operations.py`. Os mesmos resultados
alimentam JSON e exportações CSV/XLSX (`analytics_export.py`). O frontend
carrega o painel e seus gráficos SVG sob demanda. Não há nova migration.

### Recuperação de autenticação

Eventos Supabase repetidos com o mesmo usuário/token não reiniciam a consulta
já validada de `/auth/me` nem desmontam formulários. Mudança de token/usuário
continua exigindo validação. Falhas transitórias permitem repetir a consulta
com a sessão existente; 401/403 continuam bloqueando acesso. Permissões de
cada operação permanecem verificadas no backend.

### Chatbot contextual — 16/10/2026

`chat_routing` interpreta perguntas em uma allowlist com consentimento.
`chat.respond` executa serviços usando empresa/filial da requisição autorizada.
`chat_invoice` explica composição e auditoria localmente. Groq recebe somente
a mensagem, nunca os resultados do banco. Não há SQL gerado ou escrita pelo chat.
As instruções do Groq somam conhecimento estático do produto por perfil
(`chat_knowledge`), sem dados de empresa; o escopo empresa/filial é validado
antes de qualquer chamada externa.

## ANTT persistida — 20261016_0019

`antt_versions` → `antt_coefficients` e `antt_calculations`: Numeric, hashes,
vigências e snapshots. RLS sem acesso direto anon/authenticated; FastAPI valida
membership empresa/filial. Triggers impedem UPDATE/DELETE de coeficientes/memórias.
CLI `app.domain.antt.update` descobre atos oficiais e importa manifestos revisados
em transação serializada. Erro preserva a versão sem prorrogar vigência.
API: GET `/intelligence/antt/coefficients?operation_date=...`, POST
`/intelligence/antt/calculate`, GET `/intelligence/antt/history?company_id=...&branch_id=...`.
O serviço usa o banco; os arquivos oficiais alimentam apenas a importação.

### Convites de contas

`account_invitations` (migration 0020) mantém escopo definido por ADMIN, identidade
retornada por Supabase Auth e histórico de estado. FK composta protege filial/
empresa e índice único parcial impede convites abertos concorrentes ao mesmo
email normalizado. RLS bloqueia acesso direto anon/authenticated. Somente FastAPI
usa a chave administrativa, por `SUPABASE_SERVICE_ROLE_KEY`. Envio tem timeout,
sem retry automático; falhas do provedor não expõem resposta/segredo nos logs.
Endpoints: GET/POST `/admin/invitations`, POST `/{id}/revoke`, GET
`/auth/invitations/{id}` e POST `/{id}/accept`. Aceitação usa JWT verificado e lock
do convite, não perfil ativo prévio. Sem SQL livre, sem papéis em user_metadata.

### Avaliação de frota na proposta

Migration 0021 adiciona requisitos opcionais na demanda e vínculo composto
`(fleet_capability_id, carrier_company_id)` da proposta para capacidade da mesma
empresa, além de `compatibility_snapshot`. O serviço `fleet_compatibility` atende
prévia POST `/opportunities/{id}/compatibility` e revalida no envio. Resultado não
é score, recomendação nem substituto do cálculo ANTT. API de implementos global
somente leitura autenticada; manutenção permanece administrativa.

### Ingestão de pesquisa CONAB (19/10/2026)

`ml/preprocessing/conab.py` é um adaptador separado do schema de viagens: preserva
competência mensal e rastreabilidade de fonte, sem forçar atributos operacionais.
`ml/training/conab_exploration.py` reutiliza os candidatos existentes e salva
artefatos experimentais sem atualizar o manifesto de inferência operacional.
A aplicação não passa a servir previsão somente pela existência desses arquivos.

### Prospecção — revisão de 30/10/2026

`schemas/prospecting.py` valida filtros e resposta; `services/prospecting.py`
combina histórico autorizado com declarações comerciais e devolve evidências e
critérios não confirmados, sem preços de outros clientes. Cobertura de teste é
ignorada. Sem alteração de schema de banco. Frontend usa `ProspectingPage` e
componentes de resultado/detalhe em `intelligence/prospecting/`; mantém filtros
em edição separados dos aplicados e invalida seleção antes de novos convites.
