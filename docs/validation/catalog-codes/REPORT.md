# Geração automática de códigos internos

Validação local e Supabase em 21/10/2026.

## Resultado

As criações feitas pelos serviços FastAPI passam a atribuir o código no mesmo
transaction do cadastro. O contador usa um `INSERT ... ON CONFLICT DO UPDATE
RETURNING` atômico; não depende de `MAX(code) + 1`. Códigos preexistentes não
são reescritos. A migration avança contadores a partir dos códigos legados que
já usam o novo formato e dá códigos `FIL` estáveis às filiais existentes.

| Entidade | Prefixo | Escopo |
| --- | --- | --- |
| Locais operacionais (incluindo locais de cliente/fornecedor) | `LOC` | Empresa |
| Produtos | `PRD` | Empresa |
| Embalagens | `EMB` | Empresa |
| Rotas | `ROT` | Empresa |
| Unidades | `UNI` | Global |
| Tipos de veículo | `VTP` | Global |
| Implementos | `IMP` | Global |
| Filiais | `FIL` | Empresa |
| Empresas SHIPPER/CARRIER | `EMP` / `TRA` | Contador comercial existente |

Demandas, Bids, propostas, contratos, auditorias, pendências e veículos
individuais mantêm seus contadores existentes. CNPJ/CPF, município IBGE, CT-e,
identificadores fiscais e referências ANTT não são gerados pelo PROA.

## Verificações executadas

- `cd backend && .venv/bin/pytest -q`: **204 passed, 1 skipped**.
- `cd backend && .venv/bin/ruff check app tests`: aprovado.
- `cd frontend && npm run build`: aprovado (o bundler ainda informa um aviso
  preexistente de chunk JavaScript acima de 500 kB).
- `cd frontend && npm run lint`: aprovado.
- `cd frontend && npm run test:e2e -- tests/master-data.spec.ts tests/admin-master-data.spec.ts`:
  **19 passed**; inclui CRUD, código somente leitura, quick-create, escopo de
  empresa, unidades, tipos e filiais ADMIN em 1440/1024/768/390 px.
- `cd backend && .venv/bin/alembic heads`: `602f9ebde364 (head)`.
- `cd backend && .venv/bin/alembic upgrade 20261017_0021:head --sql`: SQL
  offline gerado com sucesso para a revisão nova.
- `cd backend && .venv/bin/alembic upgrade head`: aplicado no Supabase após
  autorização explícita; `alembic current` confirmou `602f9ebde364`.
- Verificação read-only no PostgreSQL: quatro filiais receberam códigos
  `FIL-000001`/`FIL-000002`, únicos dentro de cada empresa; coluna não nula,
  contador presente e unicidade confirmados.
- Após recarregar a aplicação autenticada, `/api/v1/me/memberships` e
  `/api/v1/locations` responderam HTTP 200; o topo voltou a mostrar empresa e
  filial ativa, e a tabela de locais carregou.
- `git diff --check`: aprovado.

Os testes de concorrência e rollback do contador usam SQLite em memória; os
testes de serviço também usam o banco isolado da suíte. A primeira tentativa
de aplicação falhou na consulta de inicialização dos contadores globais;
PostgreSQL reverteu a transação e a checagem confirmou que não restou alteração
parcial. O SQL foi corrigido para agregar globalmente sem agrupar por literal,
validado offline e aplicado em seguida. Não foi feito teste concorrente de
criação no PostgreSQL; a concorrência automatizada continua coberta por SQLite.

## Migration e preservação

`backend/alembic/versions/602f9ebde364_automatic_scoped_catalog_codes.py`
cria os contadores, adiciona código permanente a filiais, preserva códigos
legados, inicializa os contadores e protege códigos contra edição direta. O
downgrade bloqueia se já houver contadores ou códigos de filial emitidos, para
evitar perda de histórico. A migration foi aplicada no Supabase configurado
para esta aplicação após autorização; nenhum registro operacional foi apagado.

## Limites da evidência

As verificações Playwright da interface usam a API simulada própria dos testes;
elas não equivalem ao E2E completo contra Supabase. Esta rodada confirmou o
carregamento real de contexto e cadastro pela interface autenticada após a
migration; a concorrência real entre inserts PostgreSQL ainda não foi
exercitada.
