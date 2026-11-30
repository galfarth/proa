# PROA — Domain and Business Rules

# 1. Product purpose

PROA is a freight management platform.

Its purpose is to centralize freight-related processes that are commonly
distributed across spreadsheets, emails, transport management systems and
manual communication.

The system covers the process from freight demand creation to carrier
contracting, freight documentation, invoicing, auditing and issue management.

---

# 2. Main profiles

## Embarcador

Represents the company that needs freight transportation.

Primary responsibilities:

- create freight demands;
- publish bids;
- invite carriers;
- receive carrier proposals;
- compare proposals;
- negotiate;
- select a carrier;
- manage contracts;
- track CT-es;
- manage invoices;
- audit freight charges;
- manage operational/financial pending issues;
- analyze carriers;
- use freight intelligence tools.

## Transportadora

Represents the carrier providing transportation services.

Primary responsibilities:

- view freight opportunities;
- evaluate compatible bids;
- submit freight proposals;
- track submitted proposals;
- manage awarded contracts;
- manage required documents;
- resolve pending issues;
- manage company information.

Transportadora does not use the same operational permissions as Embarcador.

---

# 3. Main workflow

Main business flow:

1. Embarcador creates a freight demand.
2. Demand contains operational and commercial information.
3. Demand may generate multiple Bids throughout its lifecycle.
4. Eligible/invited carriers receive the Bid.
5. Carriers send proposals.
6. Embarcador compares proposals.
7. Proposal may be negotiated.
8. A carrier/proposal is selected.
9. A contract is created.
10. Freight operations generate CT-es.
11. CT-es may be associated with invoices.
12. One invoice may contain multiple CT-es.
13. Invoice/CT-e values are audited.
14. Divergences may create pending issues.
15. Pending issues are assigned, treated and resolved.

---

# 4. Demand

A freight demand represents the need to transport cargo.

The relationship is `Demand 1:N Bid`. A Demand may initially have no Bids and
may originate multiple Bids over its lifecycle: new quotation rounds,
reopening, republication, or future division of a transportation need.
These possibilities do not by themselves define automatic state transitions.

Typical fields may include:

- company;
- branch;
- origin;
- destination;
- product;
- packaging;
- volume;
- unit;
- desired collection/loading date;
- delivery conditions;
- vehicle requirements;
- operational notes;
- commercial information;
- responsible user;
- status.

Possible statuses may include:

- draft;
- quotation;
- decision;
- contracted;
- cancelled.

Status names shown to the user must follow the Portuguese Figma terminology.

---

# 5. Bid

A Bid represents the competitive freight quotation process related to a
demand.

Every Bid must belong to exactly one Demand. A Bid cannot be shared between
Demands or exist without its parent Demand.

A Bid may contain:

- demand;
- invited carriers;
- publication date;
- closing deadline;
- route;
- cargo data;
- commercial conditions;
- vehicle constraints;
- proposal rules;
- status.

A Bid may be:

- open;
- closed;
- under decision;
- awarded;
- cancelled.

---

# 6. Proposal

A proposal belongs to:

- one Bid;
- one carrier/company branch.

Proposal information may include:

- freight price;
- price per ton;
- total value;
- vehicle type;
- available capacity;
- validity;
- estimated loading availability;
- observations;
- submission date;
- status.

A carrier may update a proposal while the Bid rules allow it.

Proposal selection preserves an audit trail (Phase 2D):

- Only one active selection per Bid; no partial allocation or multiple winners.
- Proposal states: `SUBMITTED`, `SELECTED`, `NOT_SELECTED`, `EXPIRED`, `WITHDRAWN`.
  Validity is inclusive through the stated date using the existing API UTC date
  convention. Unselected proposals with a past validity date read as `EXPIRED`
  consistently in lists, counts, filters and comparison; they cannot be selected.
  A previously accepted proposal remains `SELECTED` until reversal.
- Bid states: `DRAFT` retained, `OPEN`, `UNDER_REVIEW`, `AWARDED`, `CLOSED`,
  `CANCELLED`. An OPEN Bid past its deadline reads as UNDER_REVIEW. Selection
  can end an OPEN round explicitly through confirmation, or decide one already
  UNDER_REVIEW; both become AWARDED and stop accepting proposals.
- Only the owning SHIPPER with company/branch membership can compare, select or
  reverse. Required justification, actor and timestamp are recorded. Other
  eligible proposals become NOT_SELECTED; EXPIRED/WITHDRAWN remain unchanged.
- Reversal requires a reason and preserves the original decision. Bid returns
  UNDER_REVIEW; still-valid proposals return SUBMITTED, past-validity ones become
  EXPIRED, and WITHDRAWN/EXPIRED remain unchanged. Contract linkage blocks reversal.
- Equal values are highlighted, never resolved automatically. Lowest price and
  capacity indicators compare currently valid, non-withdrawn proposals only.
  No subjective score, recommendation, prediction or regulatory inference.
- The immutable decision snapshot stores proposal/carrier IDs, total freight,
  price/t, capacity, vehicle type ID, validity, loading availability and notes,
  plus displayed carrier/vehicle names, demand volume/unit and owning company.
  Money uses Decimal and is serialized as strings.
- CARRIER sees only its own proposal and result, never competitors, comparison,
  internal justification or decision snapshot. Selection is not a Contract.
- No activity-log module exists yet. `bid_selections` records the complete
  selection/reversal history with actors and timestamps; no separate audit
  module or background expiration job is introduced.

---

# 7. Contract

A contract results from carrier selection.

A contract should reference:

- original demand;
- Bid;
- selected proposal;
- Embarcador;
- Transportadora;
- branches involved;
- route;
- negotiated values;
- contracted volume;
- consumed volume;
- remaining balance;
- validity period;
- status.

---

# 8. CT-e

CT-e means Conhecimento de Transporte Eletrônico.

Relevant information may include:

- access key;
- CT-e number;
- carrier;
- CNPJ;
- issue date;
- origin;
- destination;
- freight value;
- linked contract;
- status;
- validation status;
- divergence information.

The exact fiscal integration can be implemented progressively.

Initial versions may use imported or seeded data while preserving the final
domain model.

A CT-e may be unbilled or associated with only one active invoice. The same
CT-e must never be billed simultaneously in two invoices.

---

# 9. Invoice

Invoice represents the carrier freight billing document.

Relevant information:

- carrier;
- company/branch;
- invoice number;
- issue date;
- due date;
- total value;
- status;
- CT-es;
- audit state.

Important:

ONE INVOICE MAY CONTAIN MULTIPLE CT-ES.

The business relationship is `Invoice 1:N CT-e`.

Keep the `invoice_ctes` relationship table for flexibility and traceability,
with a `UNIQUE` constraint on `cte_id`. Uniqueness on `(invoice_id, cte_id)`
alone is insufficient because it would allow the same CT-e in two invoices.

This table holds the current association; its global uniqueness constraint
also prevents retaining multiple historical rows for the same CT-e there.
Future cancellation or reassociation rules must preserve previous associations
in an audit trail and respect the single current association. Cancellation
does not implicitly permit rebilling; that lifecycle must be defined before
implementation. Association changes require transactional API validation.

---

# 10. Audit

Auditing compares expected/contracted freight conditions with charged values.

Possible checks:

- contracted freight value;
- CT-e freight value;
- invoice total;
- route;
- carrier;
- taxes/fees if relevant;
- duplicate CT-e;
- missing CT-e;
- contract linkage;
- unexpected financial difference.

Audit result may be:

- approved;
- divergent;
- under review.

Divergences may generate a pending issue.

---

# 11. Pending issue

A pending issue represents something requiring human treatment.

It may originate from:

- contract;
- CT-e;
- invoice;
- audit;
- integration;
- documentation;
- operational process.

Fields may include:

- category;
- severity;
- status;
- responsible user;
- creation date;
- SLA/deadline;
- description;
- related entity;
- resolution;
- resolved date.

---

# 12. Carriers

Carrier management should support:

- carrier company;
- CNPJ;
- branches;
- homologation status;
- modal;
- operational regions;
- route coverage;
- performance;
- OTIF;
- last operation;
- documentation;
- contacts.

---

# 13. Companies and branches

The system must support multiple companies and branches.

Do not hardcode Porto Sul or another example company as the only company in
the data model.

Example names used in the Figma are demonstration data.

The implemented organizational entities are `companies`, `branches`,
`company_memberships` and `user_profiles`. Carriers are companies with
`company_type = CARRIER`, using the same branches structure. Do not create a
second carrier-company or carrier-branch registry.

## Phase 2C — Master Data and active organization

Private company catalogs: `locations`, `products`, `packagings` and `routes`.
Global controlled catalogs: `units` and `vehicle_types`. Private codes are
unique within a company; global codes are unique within their catalog.
Private catalog maintenance uses the existing SHIPPER profile and active
company membership. Global maintenance uses ADMIN through the API and the
units/vehicle-types UI;
operational users read global catalogs. Existing unit code, symbol, measurement
dimension and precision cannot change; name and active status can. Creating a
new global unit does not extend quotation support beyond TON, KG and UNIT.
A granular business RBAC is deferred.

The application keeps an active company and branch from the authenticated
user's memberships. A sole authorized option is selected automatically;
multiple options require a selection. The frontend context is not authority:
FastAPI validates membership and company/branch scope on every operation.
The context and private cache are cleared on logout/session changes.

Locations represent CUSTOMER, WAREHOUSE, FACTORY, PORT, FARM, BRANCH or OTHER,
with structured address and optional tax ID, coordinates and contact.
Products may suggest a default unit and packaging; these are not mandatory
product compatibility rules. Routes have a company, origin and destination;
distinct routes may share the same endpoints. Their codes, not endpoint
pairs, are unique per company.

### Automatic internal codes (20/10/2026)

Codes are generated by FastAPI/database transactions and are never typed or
chosen by the user. Private master data uses six-digit, company-scoped sequences:
`LOC` locations (including customer/supplier locations), `PRD` products, `EMB`
packagings and `ROT` routes. Shared catalogs use global sequences: `UNI` units,
`VTP` vehicle types and `IMP` vehicle implements. Branches use `FIL`, scoped to
their company. Company identifiers remain `EMP` for SHIPPER and `TRA` for
CARRIER. Existing demand, bid, proposal, contract, audit, issue and individual
vehicle formats (`DEM`, `BID`, `PROP`, `CTR`, `AUD`, `PEN`, `VEI`) continue to
use the established commercial counter.

Each counter increment is an atomic PostgreSQL UPSERT in the same transaction
as the insert; failed transactions do not publish an assigned code. Inactive
records retain their code, and counters are never reset when records are
inactivated. A company-scoped catalog may reuse the same sequence value in a
different company because uniqueness is scoped to that company. The `code`
column of a unit remains a stable generated identifier; supported quotation
units are determined by the registered symbol (`t`, `kg`, `un`), not that code.
Legacy unit/type codes remain unchanged.

External/official identifiers are not generated: CNPJ/CPF, IBGE municipality
codes, CT-e access keys/numbers, invoice numbers issued by the carrier, and
official ANTT references retain their source-specific rules. A customer or
supplier does not have a separate company registry in this model; such
operational locations receive a `LOC` code.

New Demands reference `origin_location_id`, `destination_location_id`,
`product_id`, `packaging_id`, `unit_id`, optional `vehicle_type_id` and optional
`route_id`. A selected route must have the same endpoints as the Demand.
Private references must belong to the Demand's company. Proposals gain an
optional `vehicle_type_id`. Existing text columns and records are retained
during transition; ambiguous historical text is never matched automatically.
Operational/commercial notes, delivery instructions and complementary vehicle
requirements remain text. `created_by` is unchanged: whether “Responsável”
should differ from “Criado por” is an explicit future business decision.

Inactive catalog entries remain readable in authorized history but cannot be
selected for new operations. Catalog maintenance uses activation/inactivation,
not physical deletion, and never cascades deletion into operational history.
Initial units are TON (t), KG (kg) and UNIT (un). No automatic conversion system
is introduced; preserve the existing price-per-ton rule for tonne operations.
Vehicle type is not required to publish a Bid in Phase 2C.

Quick-create is available for private locations, products, packagings and
routes using the same API validation as their full forms. A created catalog
entry survives cancellation of the enclosing Demand form. Units and vehicle
types have no operational quick-create.

Published quotation preservation proposal: an immutable, versioned operational
JSON snapshot on each Bid, captured transactionally at first publication with
IDs, codes, display names, addresses, route/distance, unit and operational
conditions. It must exclude internal commercial information from carrier
responses. Existing Bids must retain their original text and must not receive
invented historical values. This is a proposal for a separate, small change;
Phase 2C does not introduce event sourcing.

---

# 14. Predictive freight analysis

Predictive analysis estimates a market freight value based on available
historical/operational data.

Potential model inputs:

- origin;
- destination;
- distance;
- product;
- packaging;
- volume;
- vehicle;
- date;
- region;
- seasonality;
- historical freight price;
- market/operational indicators when available.

Potential output:

- predicted freight value;
- predicted price per ton;
- lower estimate;
- upper estimate;
- confidence/quality indicator.

The initial model may evolve as the TCC dataset is developed.

---

# 15. ANTT minimum freight floor

The ANTT minimum freight floor is a regulatory reference.

It is not necessarily the price practiced by the freight market.

Market freight may differ due to:

- supply and demand;
- carrier margin;
- available trucks;
- seasonality;
- route concentration;
- port activity;
- regional imbalance;
- vehicle availability;
- operational constraints.

The PROA may compare:

- ANTT minimum;
- historical price;
- predicted market freight;
- carrier proposals.

These values must remain conceptually distinct.

---

# 16. Notifications

Notifications may be generated for:

- new proposal;
- approaching Bid deadline;
- proposal selected/rejected;
- contract signature;
- document issue;
- CT-e divergence;
- invoice due date;
- audit divergence;
- pending issue deadline;
- integration failure.

---

# 17. Audit trail

Important actions should eventually be traceable.

Examples:

- user login;
- demand creation/update;
- Bid publication;
- proposal submission;
- carrier selection;
- contract changes;
- audit decision;
- issue resolution;
- permission changes.

The administration area already contains a Logs screen in Figma.

---

# 18. Permissions

Permissions should be role/profile-based.

At minimum distinguish:

- Embarcador user;
- Transportadora user;
- administrator.

Do not rely solely on hiding frontend buttons.

Backend endpoints must enforce authorization too.

Supabase is the primary infrastructure for PostgreSQL, authentication, and
Storage. FastAPI remains responsible for application business rules.
Domain operations involving business rules, authorization, auditing, or
consistency must pass through FastAPI; the frontend must not bypass that API
by accessing critical domain operations directly through Supabase.
Supabase Auth establishes identity; FastAPI enforces the operational profile,
company/branch scope, and permissions for each domain action, including
domain-related document access.

---

# 19. Demo data

Names, numbers and companies shown in the Figma may be demonstration data.

Do not confuse demonstration values with immutable business rules.

Seed data may initially reproduce the Figma so the developed application
visually matches the prototype.

## Phase 2C.1 — assisted data entry

Public CEP/CNPJ lookups are optional helpers, never a save prerequisite.
Existing/manual values, including deliberate clearing, take precedence over
suggestions. As requested on 29/10/2026, a validated CNPJ automatically fills
available fields; saving still requires review. No separate Apply action is
required. Product defaults remain overridable; changing route endpoints clears
an incompatible route in the UI, while the backend independently validates it.
New proposals accept only optional vehicle_type_id; display text is derived
from the controlled catalog. Legacy text remains readable. Vehicle spelling
variants cannot create duplicate names through the catalog API. Technical ANTT
configuration must be related by stable ID in a future phase, not inferred from
vehicle names. NCM and IBGE persistence are deferred. See [Smart Forms](SMART_FORMS.md).

## Sprint — Contratos implementados

Um contrato DRAFT nasce exclusivamente da seleção ativa de um Bid AWARDED;
criação repetida retorna o mesmo contrato. Valores aceitos vêm do snapshot.
SHIPPER edita apenas vigência/observações do rascunho, ativa e cancela somente
sem volume consumido. CARRIER apenas consulta sua empresa/filial.
Estados: DRAFT, ACTIVE, COMPLETED, CANCELLED, EXPIRED (vigência vencida na leitura).
Saldo é derivado de contratado menos consumido; nunca um terceiro valor editável.
Qualquer contrato associado bloqueia reversão da seleção, inclusive cancelado.

### CT-es — entrega operacional
CT-e manual exige contrato ativo, vigência compatível e saldo de volume. Empresa, transportadora e locais vêm do contrato; registro consome volume com lock e conclui contrato ao zerar saldo. Chave opcional de 44 dígitos é única. Conferência inicialmente PENDING, sem consulta SEFAZ. CARRIER somente consulta seus documentos.

## Correção de domínio — entrega de 03/10/2026

Esta decisão substitui os recortes anteriores que permitiam cadastro operacional
manual de CT-e ou criação de fatura pelo Embarcador.

- A Transportadora emite CT-e externamente e importa XML no PROA por upload em
  lote ou sincronização de e-mail. Ambas as entradas usam o mesmo importador.
  O XML original e seu resultado são preservados. A importação não certifica
  assinatura fiscal nem consulta SEFAZ. Contrato ambíguo nunca é escolhido
  automaticamente; a associação exige revisão explícita.
- CARRIER cria e edita cobranças DRAFT com CT-es próprios associados, não
  cancelados/substituídos e sem vínculo atual a outra cobrança. O backend
  calcula o total em Decimal e gera o número FAT-AAAA-NNNNNN. SHIPPER recebe
  apenas cobranças enviadas; não cria nem monta sua composição.
- Estados: DRAFT (Rascunho), SUBMITTED (Enviada), UNDER_AUDIT (Em auditoria),
  DIVERGENT (Com divergência), APPROVED_FOR_PAYMENT (Aprovada para pagamento),
  PAID (Paga), CANCELLED (Cancelada). Não há integração de pagamento real.
- SUBMITTED bloqueia alterações de composição. Cancelamento nesta entrega é
  restrito ao rascunho; libera os vínculos correntes e preserva a composição
  anterior em document_snapshot. Cancelamento de cobrança enviada não está
  autorizado por esse fluxo. Isso substitui a indefinição anterior sobre
  reassociação de CT-es de rascunhos cancelados.
- Auditoria é responsabilidade de SHIPPER, comparando cobrança, documentos,
  contratos e seleção aceita. Divergências impeditivas impedem aprovação para
  pagamento. Pendências devem manter referência à auditoria e ao item de origem.

### Segurança operacional global

Formulários alterados exigem confirmação antes de descarte por navegação,
fechamento, cancelamento ou troca de empresa/filial. Etapas que preservam dados,
filtros e navegação sem alterações não exigem confirmação. Reload/fechamento
usa o aviso nativo do navegador quando suportado.

Mudanças relevantes de estágio e ações destrutivas exigem revisão explícita,
com resumo dos dados, valores em BRL e quantidades na formatação central pt-BR.
Falhas preservam dados; sucesso limpa o estado pendente; requisições em andamento
bloqueiam repetição. A API continua sendo autoridade para permissões,
elegibilidade, transições e unicidade, independentemente da interface.

## Auditorias — primeiro fluxo operacional (04/10/2026)

SHIPPER inicia uma análise de fatura enviada. Cada execução preserva seus itens
e evidências; repetir o mesmo `request_id` retorna a mesma análise. Uma nova
execução gera histórico, sem substituir os resultados anteriores. O usuário
que executa a análise é registrado como responsável por ela; atribuição manual
de responsáveis e SLA permanecem sem regra definida nesta entrega.

Verificações implementadas: soma documental, duplicidade, situação e vínculo
dos CT-es, contrato, empresas/filiais, vigência, unidade, volume, rota original
do XML e condições da seleção aceita. Comparações monetárias usam Decimal.
PER_TON compara preço contratado × toneladas, arredondado para centavos;
TOTAL só calcula o esperado quando o CT-e cobre o volume integral do contrato.
TOTAL parcial e PER_TRIP permanecem não calculáveis e bloqueiam aprovação;
não há rateio automático nem tolerância financeira presumida. Rótulos legados
de rota sem correspondência verificável geram divergência, sem alterar o XML.

Análise sem impedimentos fica UNDER_REVIEW e a fatura UNDER_AUDIT; qualquer
impedimento produz DIVERGENT. SHIPPER aprova explicitamente somente a análise
mais recente, sem impedimentos, após nova verificação das evidências. A fatura
passa a APPROVED_FOR_PAYMENT, sem executar pagamento. “Aprovar com ressalva”
do protótipo não supera o bloqueio documentado. CT-es recebem a situação da
última conferência. Resultados anteriores continuam acessíveis pela fatura.
Pendências e correções de cobranças enviadas são etapas posteriores.

## Entrega de Pendências — 06/10/2026

Fluxo oficial: Fatura → Auditoria → Divergência → Pendência → Tratamento →
Reauditoria → aprovação explícita para pagamento. Resolver uma pendência não
altera a cobrança nem supera divergências. Uma pendência por item da análise,
perfil responsável explicitamente escolhido, prazo opcional sem SLA inventado,
histórico imutável de ações. CARRIER acessa somente itens atribuídos ao seu
perfil e às empresas/filiais autorizadas. SHIPPER abre/cancela; perfil responsável
assume/resolve. Casos ambíguos não são atribuídos automaticamente.
Ver estado da entrega para limites e bloqueios.

## Inteligência — fechamento 08/10/2026

Previsão PROA, referência de mercado e piso ANTT são conceitos separados.
ANTT exige características confirmadas da contratação, carga, eixos e distância
rodoviária; o formulário deriva A/B/C/D e não classifica fertilizante sem
considerar acondicionamento.
Prospecção inicial consulta somente propostas/contratos da empresa e filial
SHIPPER autorizadas, ordenados por contagens objetivas. Não publica preço de
outros clientes nem garante capacidade atual com base no histórico.
Convite é idempotente e permitido em Bid DRAFT/OPEN ainda no prazo.
Chatbot usa intents determinísticos e os mesmos serviços autorizados; nunca SQL
livre. Trocar contexto limpa o histórico da sessão. Não é um agente de decisão.

## Empresa e administração essencial (09/10/2026)

CARRIER mantém endereço, contato, cobertura por UF e tipos de veículo por FK da
empresa autorizada. Identificação jurídica/CNPJ e filiais são mantidos por ADMIN.
Cadastros inativos continuam referenciados no histórico. ADMIN gerencia contas
existentes e vínculos compatíveis com o perfil; não pode bloquear a própria conta
nem o último administrador. Meu perfil altera somente nome. Não há troca livre
SHIPPER/CARRIER nem papel de auditor inventado a partir do protótipo.

Dashboard apresenta totais do contexto autorizado. “Valor em faturas divergentes”
é o valor integral dessas faturas, não uma estimativa do impacto das diferenças.
Pendências abertas incluem OPEN e IN_PROGRESS. Demandas abertas incluem rascunhos
e demandas em cotação; decisões encerradas não entram nesse indicador.

## Devolução e regularização de cobrança — 13/10/2026

SHIPPER pode devolver exclusivamente uma fatura DIVERGENT, com motivo obrigatório.
A cobrança retorna a DRAFT (apresentada como “Em correção”), mantendo submitted_at
para continuar visível ao Embarcador. Uma única correção fica aberta por fatura.
A composição anterior, ator e instante são preservados em invoice_corrections;
o reenvio registra seu ator e instante. Cobrança já enviada não pode ser cancelada
como um rascunho nunca enviado. A devolução não altera XML, contrato ou auditoria.

CARRIER pode retirar o documento incorreto da composição e importar seu XML
substituto externo. A substituição preserva o CT-e anterior como SUBSTITUTED e
recalcula o consumo contratual. A nova composição é calculada pelo servidor.
Reenviar sem corrigir não supera bloqueios: uma nova auditoria e aprovação
explícita continuam obrigatórias. Resolver pendência também não aprova a fatura.

Associação automática ocorre somente com um contrato compatível autorizado
(empresa, filial, emitente, tomador, vigência, rota, unidade e saldo). Ambiguidade
ou ausência de contrato mantém PENDING_ASSOCIATION. Novos snapshots contratuais
preservam município/UF separadamente do nome amigável do local; históricos
existentes não são reescritos.


## Códigos comerciais — 14/10/2026

Códigos comerciais são independentes dos UUIDs. Novos registros usam sequência global por prefixo/ano; EMP/TRA não reiniciam. Códigos legados e fiscais são preservados. Política e inventário em [CODES.md](CODES.md).


## Capacidades e frota — 15/10/2026

Capacidade comercial sem placa e veículo individual são entidades separadas.
Catálogos existentes preservados, implementos mantidos pelo ADMIN, FK composta
protege o vínculo à empresa. Regras, APIs e limites em [FLEET.md](FLEET.md).

### Indicadores analíticos

As fórmulas, datas de inclusão e limitações estão em `ANALYTICS.md`.
Valor contratado, valor faturado e pagamento são conceitos distintos.
O painel não atribui economia ou desempenho logístico sem dados comparáveis.
A proporção de propostas selecionadas reflete o estado atual da coorte;
não constitui recomendação de transportadora.

### Respostas operacionais no chatbot

Consultas são somente leitura, com o mesmo contexto/perfil das telas. Auditoria
interna é exclusiva do SHIPPER autorizado. CARRIER consulta composição própria
e pendências compartilhadas. Contratado/faturado não significa pagamento.

## ANTT — 17/10/2026

Referência regulatória com versões persistidas e confirmadas por data. Origem,
destino, fonte/distância rodoviária e enquadramento são obrigatórios. Retorno
obrigatório e pedágio discriminados; previsão de mercado é separada. Memória
imutável por empresa/filial/ator preserva a consulta. Datas sem cobertura confirmada
são rejeitadas. Regras/limitações: `backend/app/domain/antt/README.md`.

### Convites de contas (17/10/2026)

ADMIN pode convidar novos usuários SHIPPER/CARRIER para uma empresa ativa compatível,
com filial específica ou todas as filiais. Convite não concede ADMIN. Somente a
identidade Supabase vinculada ao envio pode aceitar; perfil e membership surgem
juntos na aceitação, antes disso não há acesso operacional. Convites expiram em
24h e podem ser revogados; histórico de envio/falha/aceitação é preservado.
Contas existentes continuam pelo fluxo de manutenção de vínculos. SMTP/entrega
real pendentes conforme `docs/validation/invitations/REPORT.md` (removido; disponível no histórico do Git).

### Compatibilidade na cotação (17/10/2026)

A demanda pode exigir implemento, capacidade mínima por veículo e limite de eixos
operacional. A proposta vincula capacidade da própria transportadora e recebe
avaliação objetiva COMPATIBLE/PARTIAL/INCOMPATIBLE. Violação conhecida bloqueia
envio no backend; dados desconhecidos/texto livre exigem conferência explícita
quando aplicável, sem inferência regulatória. Não comparar volume total da demanda
à capacidade de um veículo. Evidência fica salva na proposta e seleção; alterações
posteriores da frota não reescrevem essa análise. Ver relatório de compatibilidade.

### Pesquisa de preços e evidências conformes (19/10/2026)

Observação CONAB por rota/competência não equivale a viagem, contrato ou CT-e.
O experimento usa R$/t e não deduz volume ou custo total. Sem promoção operacional.
Na auditoria, títulos de regras conformes agora indicam conformidade; regras
reprovadas preservam descrição de divergência. Isso não altera evidências, valores,
classificações persistidas nem a decisão de aprovação.

### Formulário e saída da calculadora ANTT — 19/10/2026

Origem/destino são municípios do catálogo oficial IBGE; rotas locais preenchem
os pontos apenas após correspondência confirmada. Distância exige km positivo,
fonte declarada e confirmação humana; nunca se usa distância em linha reta.
Data, enquadramento, carga, eixos, aplicabilidade e pedágio exigem informação ou
confirmação explícita. A aplicação deriva A/B/C/D de composição veicular e
operação convencional/alto desempenho; alto desempenho requer aceite específico.
A API falha fechada sem versão vigente confirmada, coeficiente da combinação ou
confirmações obrigatórias.

O piso por viagem é distinto do pedágio: `minimum_freight` inclui retorno vazio
somente nas hipóteses normativas selecionadas e não inclui pedágio;
`total_with_additions` é o piso mais o pedágio informado em separado. Componentes
monetários usam Decimal e ROUND_HALF_UP para centavos. Alterar data, distância,
carga, veículo ou municípios invalida o resultado/confirmações anteriores.
A série CONAB é pesquisa histórica em R$/t e não é comparável diretamente ao piso
por viagem. Forecasts futuros não são exibidos sem validação temporal adequada.

## Prospecção — revisão de 30/10/2026

A busca combina cadastro comercial público e histórico restrito à empresa/filial
SHIPPER autorizadas. Cobertura de desenvolvimento não constitui evidência de
atendimento. Cobertura por UF não comprova município/rota nem produto; candidatos
sem comprovação recebem indicação explícita. Capacidade e data comprovadas devem
pertencer à mesma declaração. O modo estrito é padrão na API;
`include_unconfirmed=true` inclui potenciais com capacidade/período desconhecidos,
sem superar incompatibilidade conhecida. Não implica homologação ou RNTRC atual.
Convite é registro no PROA após confirmação explícita, sem mensagem externa, e
mantém idempotência e regras de Bid. Ver entrega `final-acceptance/PROSPECCAO_2026-10-30.md` (removido; disponível no histórico do Git).

### Contratação direta registrada pelo embarcador — 31/10/2026

Além da contratação por proposta selecionada, o embarcador pode gerar um contrato
em rascunho diretamente de um Bid publicado (`OPEN`/`UNDER_REVIEW`), informando
transportadora convidada, filial ativa, valor, vigência, pagamento e justificativa.
Essa alternativa foi solicitada para a apresentação acadêmica e não exige XML.
A ativação continua explícita e sujeita à vigência do contrato.

O contrato recebe `contracting_method=DIRECT`, com autoria e condições preservadas
em `commercial_snapshot`. Não são criadas propostas ou seleções em nome da
transportadora. As referências a proposta/seleção ficam nulas exclusivamente
nessa modalidade, protegidas por restrição no banco. No fluxo anterior, permanecem
obrigatórias. O Bid muda para `AWARDED` na mesma transação, encerrando novos envios;
propostas submetidas anteriormente ficam `NOT_SELECTED`. Repetir a mesma requisição
não gera outro contrato. Uma contratação existente impede nova contratação no Bid.

A base de preço do Bid é preservada: `TOTAL` representa o total informado;
`PER_TON` exige demanda em toneladas e calcula total com Decimal e arredondamento
monetário; `PER_TRIP` preserva o preço por viagem, sem presumir quantidade de viagens
ou permitir auditoria automática de preço sem regra contratual correspondente.

A contratação direta não equivale a aceite eletrônico da transportadora nem a
comprovação fiscal. Importação de CT-e, conferência de faturas e bloqueios de
divergências permanecem independentes. AUD-2026-000003 não foi alterada.
