# Geração automática de códigos internos

Validação local em 21/10/2026.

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
- `git diff --check`: aprovado.

Os testes de concorrência e rollback do contador usam SQLite em memória; os
testes de serviço também usam o banco isolado da suíte. A migration foi
revisada e compilada para PostgreSQL offline. **Nesta execução não foi feita
uma gravação integrada em PostgreSQL/Supabase real, nem a migration foi
aplicada a um banco hospedado.** A validação real de concorrência PostgreSQL e
do formulário contra esse banco depende de um ambiente de teste PostgreSQL e
da aplicação da migration nele. Nenhuma alteração em produção foi feita.

## Migration e preservação

`backend/alembic/versions/602f9ebde364_automatic_scoped_catalog_codes.py`
cria os contadores, adiciona código permanente a filiais, preserva códigos
legados, inicializa os contadores e protege códigos contra edição direta. O
downgrade bloqueia se já houver contadores ou códigos de filial emitidos, para
evitar perda de histórico. A migration ainda precisa ser aplicada no ambiente
PostgreSQL de destino em uma janela autorizada.

## Limites da evidência

As verificações Playwright da interface usam a API simulada própria dos testes;
não equivalem a um E2E com Supabase real. Os testes automatizados provam a
alocação concorrente no SQLite e a integração dos serviços com os modelos de
teste, mas não provam o comportamento concorrente de PostgreSQL até rodar a
migration e os testes de integração num PostgreSQL de teste.
