# PROA — Relatório de testes e verificações

**Execução: 19/10/2026.** Os números abaixo são desta rodada, não contadores históricos.

Inventário cobriu **22 módulos**, com **31 funcionalidades** avaliadas na matriz de [auditoria geral](PROA_AUDITORIA_GERAL.md).

## Resultado

| Verificação | Resultado real |
|---|---|
| Backend completo — `.venv/bin/pytest -q --tb=short` | **196 passed, 1 skipped, 2 warnings**, 23,93 s |
| PostgreSQL remoto de desenvolvimento — `PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_remote_quotation.py -q --tb=no` | **1 passed**, 42,22 s; teste transacional opt-in |
| Ruff — `.venv/bin/ruff check app tests` | Aprovado |
| Frontend Playwright — `npm run test:e2e -- --reporter=line` | **100 passed**, aproximadamente 1,6 min |
| ESLint — `npm run lint` | Aprovado |
| TypeScript — `npm run typecheck` | Aprovado |
| Build — `npm run build` | Aprovado; bundler alerta chunk acima de 500 kB |
| Auditoria de dependências runtime — `npm audit --omit=dev --audit-level=high` | 0 vulnerabilidades high/critical reportadas |
| Alembic — `current`, `heads`, `check` | local/remoto `20261017_0021`; sem drift |

## Fluxos cobertos

- Financeiro real em desenvolvimento: demanda/Bid/proposta/seleção/contrato, dois XMLs de demonstração sanitizados, divergência de R$80, devolução, substituição, reenvio, resolução da pendência, reauditoria e aprovação para pagamento. IDs/valores em `docs/validation/final-acceptance-2026-10-19/REPORT.md`. Não foi pagamento e XML não é documento fiscal emitido.
- Convite real: emitido por ADMIN de desenvolvimento, recebido/aceito pelo destinatário autorizado, conta CARRIER ativa e primeiro login confirmados. Evidência sanitizada em `docs/validation/invitations/real-acceptance-20261019.json`.
- Frota: compatibilidade COMPATIBLE/PARTIAL/INCOMPATIBLE via testes; serviço revalida no envio da proposta.
- ANTT: coeficientes e casos oficiais registrados nos relatórios; fronteiras fora da cobertura bloqueadas.
- ML: treinamento experimental sobre dado CONAB real e diagnósticos executados; não é E2E operacional nem modelo promovido.
- Isolamento: testes automatizados por empresa/perfil e um teste PostgreSQL transacional remoto nesta rodada.

## Limitações da execução

- Testes E2E frontend são automatizados com a arquitetura do projeto e podem interceptar APIs; não devem ser confundidos com o cenário financeiro real documentado.
- Um teste de backend foi skip conforme opt-in/projeto; o teste remoto de cotação foi executado separadamente e passou.
- Não foi repetido nesta rodada o E2E financeiro manual, convite, chamada real Groq ou calculadora ANTT; evidências existentes permanecem referenciadas.
- Não houve teste de produção, emissão SEFAZ, pagamento, pentest ou carga.
- O build é válido, mas o aviso de chunk grande permanece como melhoria de performance.
- Duas warnings de backend são avisos, não falhas.

## Reprodução local

Backend, de dentro de `backend/`:

```sh
.venv/bin/pytest -q --tb=short
.venv/bin/ruff check app tests
PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_remote_quotation.py -q --tb=no
```

Frontend, de dentro de `frontend/`:

```sh
npm run test:e2e -- --reporter=line
npm run lint
npm run typecheck
npm run build
```

O teste PostgreSQL exige configuração local autorizada em `backend/.env`; nunca registrar a URL ou credenciais em artefato.
