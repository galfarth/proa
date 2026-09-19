# PROA — Instructions for Codex

## 1. Project

PROA is a freight management platform developed as part of a university TCC.

The application centralizes the freight management workflow from the creation
of a freight demand to contracting, CT-e management, invoicing, auditing and
operational issue management.

The project contains two primary operational profiles:

- Embarcador
- Transportadora

There is also an administrative context.

Read the documentation in `docs/` before making architectural or business
decisions.

---

## 2. Required documentation

Before starting substantial work, read:

- `docs/FIGMA.md`
- `docs/DOMAIN.md`
- `docs/ARCHITECTURE.md`
- `docs/IMPLEMENTATION_PLAN.md`

Do not invent business rules when they are already documented.

If a rule is unclear, preserve the existing behavior and report the ambiguity
instead of silently inventing a solution.

---

## 3. Figma

The official visual reference is:

PROA — Protótipo Final TCC

Figma file key:

`3sTAHtR8M4jTfuAKDDvKXa`

Use only the V2 LIVE frames as the primary design reference.

Official starting frame:

`145:5302 — AUTH-01 — Login — LIVE`

Use the Figma MCP before implementing a screen.

For each screen:

1. Read the frame design context.
2. Inspect the screenshot.
3. Inspect the available assets.
4. Identify spacing, typography, colors, borders, shadows and dimensions.
5. Implement the screen.
6. Run the application.
7. Compare the rendered result with the Figma.
8. Correct meaningful visual differences before considering the screen complete.

Do not redesign the application unless explicitly requested.

Do not replace real Figma assets with arbitrary placeholders when the original
asset is available.

---

## 4. Important Figma rule

The Figma defines visual structure and interaction intent, but known prototype
inconsistencies must NOT be reproduced as business rules.

In particular, never mix Embarcador information into Transportadora screens.

Known prototype inconsistencies may include:

- Transportadora screens displaying Embarcador user information in the topbar.
- Transportadora screens containing actions inherited from Embarcador.
- Legacy/non-LIVE frames still existing in the Figma file.

When this happens:

- preserve the visual layout;
- follow the business rules from `docs/DOMAIN.md`;
- use the correct profile-specific content.

---

## 5. Frontend stack

Use:

- React
- TypeScript
- Vite
- React Router

Prefer strong typing.

Avoid `any` unless there is a justified reason.

Create reusable components rather than duplicating the same UI.

Examples:

- Button
- Input
- PasswordInput
- Select
- DatePicker
- DateRangePicker
- Checkbox
- Badge
- Card
- Table
- Drawer
- Modal
- Pagination
- Sidebar
- Topbar
- FilterBar
- EmptyState
- LoadingState
- ErrorState

---

## 6. Backend stack

Use:

- Python
- FastAPI
- Pydantic
- SQLAlchemy or an equivalent well-supported ORM

Database:

- PostgreSQL
- Supabase may be used as the hosted PostgreSQL/Auth/Storage provider.

Predictive analysis:

- Python
- pandas
- scikit-learn

Keep predictive model code separated from generic HTTP/API code.

---

## 7. Main business workflow

The central PROA workflow is:

Demand
→ Bid
→ Carrier proposals
→ Carrier selection
→ Contract
→ CT-es
→ Invoice
→ Audit
→ Pending issue / resolution

In Portuguese:

Demanda
→ Bid
→ Propostas
→ Contratação
→ CT-es
→ Fatura
→ Auditoria
→ Pendência

Do not break this relationship when designing the data model.

---

## 8. Profiles

### Embarcador

Main modules:

- Visão geral
- Demandas e Bids
- Contratos
- CT-es
- Faturas
- Auditorias
- Pendências
- Transportadoras
- Inteligência
- Chatbot PROA

The Embarcador creates demands and bids and evaluates carrier proposals.

### Transportadora

Main modules:

- Visão geral
- Oportunidades
- Minhas propostas
- Contratos
- Documentos
- Pendências
- Empresa

The Transportadora must NOT create an Embarcador freight demand.

It views compatible opportunities and submits proposals.

Never mix:

- navigation items;
- user names;
- roles;
- actions;
- permissions;
- terminology

between the two profiles.

---

## 9. Multi-company support

The system must support:

- companies;
- branches/filiais;
- users belonging to companies;
- users having roles/permissions;
- carrier companies with multiple branches.

Do not model the application assuming one fixed company.

---

## 10. CT-e and invoice relationship

An invoice may contain multiple CT-es.

The database must support this explicitly.

Do not store a single `cte_id` directly on the invoice if that prevents
multiple CT-es per invoice.

Use a proper relationship/junction structure when appropriate.

---

## 11. Filters

Filters are contextual.

Do not build one generic filter form and reuse inappropriate fields everywhere.

### Demandas e Bids

Expected filters:

- status
- empresa / filial
- origem
- destino
- produto
- período
- responsável

### Contratos

Expected filters:

- transportadora
- filial
- status
- vigência
- rota
- produto

### CT-es

Expected filters:

- período de emissão
- transportadora
- CNPJ
- origem
- destino
- contrato
- fatura
- conferência
- divergência

### Faturas

Expected filters:

- período de emissão
- vencimento
- transportadora
- status
- situação dos CT-es

### Auditorias

Expected filters:

- período da análise
- transportadora
- status da auditoria
- classificação da divergência
- responsável
- impacto financeiro

### Pendências

Expected filters:

- severidade
- categoria
- responsável
- prazo / SLA
- origem da pendência
- status
- período de abertura

### Transportadoras

Expected filters:

- homologação
- modal
- cobertura
- região
- OTIF
- última operação

### Oportunidades da Transportadora

Expected filters:

- status
- embarcador
- origem
- destino
- produto
- data de coleta
- faixa de volume

### Minhas propostas

Expected filters:

- status
- embarcador
- rota
- produto
- período de envio
- faixa de valor

### Logs

Expected filters:

- período
- usuário
- módulo
- evento
- origem
- resultado

---

## 12. Predictive analysis

The predictive feature must be treated as a real application module, not as a
static decorative card.

The system should eventually accept operational input such as:

- origin
- destination
- product
- volume
- date
- vehicle type
- relevant freight characteristics

and return a freight estimate.

Keep model training and prediction logic isolated in the backend.

Example structure:

`backend/app/ml/`

with modules for:

- preprocessing
- training
- prediction
- evaluation

Do not hardcode fictitious prediction results once the real predictive module
is implemented.

---

## 13. ANTT minimum freight floor

The Piso Mínimo ANTT is a regulatory reference.

Do not treat the ANTT minimum freight floor as automatically equal to the
actual market freight price.

The predictive market freight estimate and the regulatory floor are different
concepts.

The application may compare them, but it must not confuse them.

---

## 14. Code organization

Avoid giant files.

Do not place the entire application inside `App.tsx`.

Prefer domain/module organization.

Example frontend structure:

frontend/src/

- components/
- layouts/
- pages/
- features/
- services/
- hooks/
- types/
- routes/
- utils/

Example backend structure:

backend/app/

- api/
- models/
- schemas/
- services/
- repositories/
- ml/
- core/

---

## 15. API rules

Use clear REST-style endpoints.

Prefer consistent resources such as:

- `/auth`
- `/users`
- `/companies`
- `/branches`
- `/demands`
- `/bids`
- `/proposals`
- `/contracts`
- `/ctes`
- `/invoices`
- `/audits`
- `/issues`
- `/carriers`
- `/predictions`

Validate request and response data.

Do not expose database internals directly to the frontend.

---

## 16. Loading, errors and empty states

Screens that depend on API data must account for:

- loading;
- empty result;
- no search results;
- API error;
- permission denied;
- success feedback.

The Figma contains LIVE state screens that can be used as visual reference.

---

## 17. Accessibility and UX

Use semantic HTML where possible.

Inputs must have labels.

Buttons must be real buttons.

Clickable cards must be keyboard-accessible when applicable.

Maintain sufficient contrast.

Do not remove visible focus indication without replacing it with an accessible
alternative.

---

## 18. Development workflow

Do not attempt to implement all Figma screens in one pass.

Work incrementally.

For each module:

1. inspect Figma;
2. understand business behavior;
3. create or reuse components;
4. implement;
5. run;
6. validate;
7. fix;
8. commit.

Prefer one complete vertical flow over many static unfinished pages.

---

## 19. Do not fake completion

A screen is not complete merely because it renders.

Before declaring a screen or feature complete, verify:

- TypeScript compiles;
- application starts;
- no relevant console errors exist;
- navigation works;
- correct profile is displayed;
- relevant interactions work;
- loading/error states are considered;
- visual output reasonably matches Figma;
- reusable components are used where appropriate.

---

## 20. Tests

Add tests for important business logic.

At minimum prioritize tests for:

- authentication behavior;
- role/profile restrictions;
- bid/proposal workflow;
- contract creation;
- CT-e/invoice relationships;
- audit calculations;
- prediction API preprocessing.

Do not spend time testing purely decorative markup before core business logic.

---

## 21. Security

Never commit:

- passwords;
- API keys;
- service-role Supabase keys;
- database passwords;
- private tokens.

Use environment variables.

Keep `.env` outside Git.

Provide `.env.example` when configuration values are required.

---

## 22. Git

Make focused changes.

Avoid unrelated refactors while implementing a requested screen.

Prefer commits by feature/module.

Examples:

- `feat(auth): implement login screen`
- `feat(demands): create demand workflow`
- `feat(filters): add contextual demand filters`
- `feat(carrier): implement opportunities`
- `fix(auth): align login with Figma`
- `refactor(ui): extract reusable table component`

---

## 23. Language

Code identifiers should preferably be in English.

User-facing interface text should follow the Portuguese wording established in
the Figma.

Do not casually rewrite interface terminology.

---

## 24. Final rule

When Figma, business documentation and existing code disagree:

1. protect business correctness;
2. preserve intended visual design;
3. avoid silently guessing;
4. clearly report the discrepancy.
