# Central de Inteligência — evidências de validação (19/10/2026)

## Backtest CONAB executado nesta rodada

Comando, executado a partir de `backend/` contra o CSV real revisado e o
manifesto de procedência local:

```sh
.venv/bin/python - <<'PY'
from app.ml.evaluation.interactive_backtest import catalog, run_backtest
c = catalog()
r = run_backtest(date_from=None, date_to=None, origin_city=None, origin_state=None,
                 destination_city=None, destination_state=None,
                 distance_min=None, distance_max=None)
print(c["records"], c["rejected_records"], c["dataset_hash"])
print(r["experiment_version"], len(r["folds"]), r["metrics"])
PY
```

Resultado: 868 linhas de entrada na revisão, 846 aceitas, 22 rejeitadas; período
de 2023-11 a 2026-08, 11 competências esparsas e 97 rotas geográficas presentes
no conjunto aceito pelo adaptador. Hash SHA-256:
`d395e66bbe3b9adf3ce527ac65472b1a35641a19fb9ca659d3289367e0487d5f`.

O protocolo `rolling-origin-1` avaliou seis competências, totalizando 486
previsões fora de cada janela de treino para cada algoritmo. Métricas agregadas
em R$/t (MAPE em percentual):

| Algoritmo | MAE | RMSE | MAPE | R² | Previsões |
|---|---:|---:|---:|---:|---:|
| RLM | 22,05 | 28,51 | 9,86% | 0,9169 | 486 |
| SVR | 21,36 | 28,55 | 10,09% | 0,9166 | 486 |
| MLP | 21,44 | 29,87 | 10,26% | 0,9087 | 486 |
| Baseline mediana | 76,71 | 102,91 | 35,16% | -0,0829 | 486 |

Essas métricas são exploratórias e descritivas, não uma avaliação point-in-time:
as publicações não têm timestamp de disponibilidade; as dobras são competências
mensais irregulares; nenhuma rota testada é inédita; e o alvo é pesquisa CONAB,
não frete contratado. Portanto, a pequena diferença de MAE entre SVR/RLM não
define modelo vencedor, não promove modelo operacional e não sustenta intervalo
de confiança. O teste de rota inédita permanece no relatório científico anterior
`docs/validation/final-acceptance-2026-10-19/ml-additional-diagnostics.json`.

## ANTT

Fonte persistida: Portaria SUROC nº 22/2026, 272 coeficientes nas tabelas A–D,
vigente a partir de 30/09/2026, confirmação documental até 19/10/2026. O banco
de teste importa a publicação e valida valores de `CCD × distância + CC` em
Decimal, a curva por distância e as combinações categoria/carga/eixos. Sem
confirmação de alto desempenho, a comparação omite C/D; teste separado confirma
que essas categorias aparecem quando essa confirmação é fornecida. A versão
única armazenada não permite gráfico de evolução normativa real nem cálculo
antes do período coberto ou depois da data confirmada.

## Execução automatizada

- Backend: `.venv/bin/pytest tests/test_intelligence.py -q` — 6 aprovados.
- Ruff: `ruff check` e `ruff format --check` nos cinco arquivos do módulo — aprovados.
- Frontend: `npm run build` — aprovado; Vite reporta o chunk principal existente
  de aproximadamente 667 kB acima do aviso padrão de 500 kB.
- Frontend: `npm run lint` — aprovado sem warnings.
- Playwright: `npm run test:e2e -- tests/intelligence.spec.ts --reporter=line` —
  1 aprovado; valida filtros, backtest, export CSV, cálculo, histórico e telas
  sem overflow em 1600, 1366, 1024 e 768 px.

O Playwright usa respostas API mockadas para exercitar a interface; não é um E2E
integrado ao Supabase. Os testes backend do endpoint de backtest leem a base real
CONAB/procedência local; testes ANTT usam banco SQLite de teste com a publicação
oficial importada, não o PostgreSQL hospedado de produção. Nenhum deploy,
alteração de produção ou envio externo foi realizado.

## Capturas

- `intelligence-predictions-1600.png`
- `intelligence-predictions-1366.png`
- `intelligence-predictions-1024.png`
- `intelligence-predictions-768.png`
- `intelligence-antt-1600.png`
- `intelligence-antt-parameters-1600.png` (formulário de parâmetros alinhado à calculadora ANTT)
- `intelligence-antt-1366.png`
- `intelligence-antt-1024.png`
- `intelligence-antt-768.png`

As capturas são evidência visual da interface com respostas controladas no teste
de navegador; valores exibidos nelas são fixtures de teste, não resultados
operacionais do PROA.

## Rodada de padronização da interface e cálculo — 20/10/2026

Validação detalhada das mudanças desta rodada, incluindo contrato dos campos,
municipalidades IBGE, retorno vazio/pedágio, regras de comparação e bloqueios
científicos: [PROA_INTELIGENCIA_PADRONIZACAO_ACEITE.md](../../PROA_INTELIGENCIA_PADRONIZACAO_ACEITE.md).
Testes focados atuais: 45 backend aprovados; lint, typecheck, build e 1 cenário
Playwright aprovados. A evidência continua controlada/mocada no navegador e não
substitui integração Supabase de homologação.
