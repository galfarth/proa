# Matriz de testes

Rodada atual: **615 testes automatizados aprovados** (506 backend + 2 PostgreSQL + 107 navegador). Os dois testes remotos pulados na execução padrão foram executados separadamente. Reexecuções não são somadas.

| Verificação | Resultado | Evidência |
|---|---|---|
| Backend completo | 506 aprovados, 2 pulados por opt-in remoto | `evidence/backend-final.txt` |
| PostgreSQL remoto (os dois opt-in) | 2 aprovados | `evidence/postgres-final.txt` |
| Frontend Playwright completo | 107 aprovados | `evidence/frontend-final.txt` |
| Ruff | aprovado | `evidence/ruff-final.txt` |
| ESLint | aprovado | `evidence/frontend-lint-final.txt` |
| TypeScript e build Vite | aprovado | `evidence/build-final.txt` |
| Alembic schema drift | nenhuma operação pendente | `evidence/alembic-check.txt` |
| Navegador com Auth/API/Postgres reais | ver contagem e cada asserção | `evidence/live-validation.json` |
| Calculadora ANTT externa, navegador real | 5 casos coincidentes | `evidence/antt-official-browser.json` |
| Coeficientes publicados | 272 pares coincidentes | `evidence/official-source-check.json` |
| Backtest científico | 4 métodos, 6 dobras, 486 observações por método | `evidence/ml-reproduction.json` |

Os 272 casos ANTT de regressão integram a contagem do backend. Não devem ser somados novamente. Os testes Playwright determinísticos interceptam API/Auth; o script `validate-final-live.mjs` usa sessões reais, sem interceptações, trace, HAR ou exportação de tokens.

Cobertura: autenticação, autorização, multiempresa, demanda/bid/proposta/seleção, contratos, CT-e múltiplos por fatura, substituição XML, devolução, reenvio, reauditoria, histórico, bloqueios financeiros, cadastros, códigos automáticos, compatibilidade e dimensões, frontend/validação/erros/navegação e layout. Suíte visual usa 1600/1366/1024/768 px; auditorias reais também em 390 px. Prints não são teste de carga, pentest ou prova de entrega de e-mail.

Avisos mantidos: duas depreciações Starlette/anyio no backend e chunk principal Vite de aproximadamente 731 kB. Build não falhou. Não foi instalado driver alternativo apenas para silenciar aviso.
