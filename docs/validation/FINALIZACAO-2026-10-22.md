# Verificação de entrega — 22/10/2026

Este relatório registra verificação parcial, não homologação. A pasta
aberta não tem `.git`; não foi possível verificar o commit 122ab7c ou o diff.
Não houve publicação nem migration.

| Item | Evidência e resultado | Pendência |
| --- | --- | --- |
| Distância | `IntelligencePage.tsx`: dois campos no código estão em ramos mutuamente exclusivos; E2E ANTT verifica um campo. API usa `distance_km` uma vez; raio é parcela comercial separada. | Validação autenticada ponta a ponta ainda necessária. |
| UF e ICMS | `icms.ts`, resolução Senado 22/1989; o E2E verifica SC/GO, AP/GO e operação interna. A taxa é sugestão alterável. | Validação fiscal para o caso concreto e suas exceções. |
| Carga, eixos e ANTT | E2E `antt-uf.spec.ts` usa seletores; testes `test_antt_versions.py` conferem cálculo, tabela e limites. PostgreSQL: SUROC-22-2026, 272 coeficientes, 30/09 a 19/10/2026 confirmados. | Confirmar fonte oficial para data posterior; não ampliar período sem revisão. Testar API e tela autenticadas com banco real. |
| Composição comercial | `commercial.py`, `CommercialQuote.tsx` e `test_commercial_freight.py`; premissas e exemplo em `REFERENCE-2026-10-22.md`. | Imagem não identifica data, carga ou tabela; conferir sua origem e enquadramento fiscal. |
| Chat | `ChatLauncher.tsx`: Escape e botão interno devolvem o foco ao lançador; testes de navegador e tamanhos desktop/celular com respostas simuladas. | Validar com sessão real, conteúdo real e revisão de acessibilidade assistiva. |
| Histórico CONAB | `reviewed_frame()` falha: ausentes `backend/app/ml/data/raw/fretes_historicos.csv` e `ibge_municipalities.json`; endpoint retorna 503. Evidência de revisão existe, mas não substitui os dados. Filtros agora invalidam resultados anteriores e cancelam consulta pendente. | Restaurar os arquivos originais revisados, conferir SHA-256 e executar API e gráficos com dados reais. Previsão operacional permanece bloqueada. |
| Cadastros e códigos | E2E de cadastros aprovado em execução ampla; testes CEP atualizados para código gerado automaticamente. Não foram alterados registros. | Auditoria de nomes e dados de demonstração no ambiente real não concluída; preservar identificadores e vínculos. |
| Fluxos principais | E2E geral inicial: 96 aprovados, 7 falharam; falhas relacionadas a seletores antigos atualizadas; contratos reaprovados isoladamente. Execuções Playwright simultâneas interferiram em artefatos. | Rodar novamente a suíte inteira sem concorrência entre execuções; validar fluxo real de Demanda a auditoria. |
| Banco / credenciais | PostgreSQL respondeu SELECT 1, revision `602f9ebde364` e consulta de versões ANTT em leitura. | Nenhuma sessão autenticada de teste foi disponibilizada para validar gravação real da cotação. |

## Comandos

- Backend `.venv\Scripts\python -m pytest -q`: 209 passaram, 2 falharam por arquivos CONAB/IBGE ausentes, 1 ignorado.
- Backend testes focados `tests/test_commercial_freight.py tests/test_antt_versions.py`: 16 passaram.
- Backend `ruff check .`: 61 falhas preexistentes, principalmente migrations; verificação dos arquivos de cálculo/teste passou.
- Frontend `npm run lint` e `npm run build`: aprovados; build alerta sobre chunk acima de 500 kB.
- Frontend testes dirigidos de ANTT, análise e chat: 4 passaram com rotas simuladas; CEP/quick-create: 3 passaram.

Fontes: [Portaria SUROC 22/2026](https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=7782&cod_modulo=421&link=S&numeroAto=00000022&orgao=SUROC%2FANTT%2FMT&seqAto=000&tipo=POR&valorAno=2026), [Resolução do Senado 22/1989](https://legis.senado.leg.br/norma/586152/publicacao?tipoDocumento=RSF&tipoTexto=ATU).
