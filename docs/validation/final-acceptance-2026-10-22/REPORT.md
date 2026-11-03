# Revisão de aceite — 22/10/2026

Esta revisão preserva os coeficientes imutáveis da Portaria SUROC 22/2026,
confirma a cobertura somente até 22/10/2026 e separa o piso legal da simulação
comercial. Nenhuma migration de produção, publicação ou commit foi executado.

## Evidências por requisito

| Requisito | Resultado e evidência | Limite ou pendência |
|---|---|---|
| Distância duplicada | `frontend/src/features/intelligence/IntelligencePage.tsx`: existe um único campo de distância rodoviária. O campo condicional é para distância do retorno vazio e alimenta outra parcela normativa. O E2E garante contagem 1. A distância principal vai uma vez ao cálculo de piso ou à estimativa por operação; o backtest histórico tem filtros próprios de distância mínima/máxima. | Nenhum segundo campo duplicado encontrado no código atual. A captura do usuário não estava anexada nesta sessão. |
| UF/ICMS | A tela sugere 7% para SC→GO e 12% nas demais rotas interestaduais gerais cobertas pela Resolução Senado 22/1989, com regra e fonte visíveis. Operação interna não recebe sugestão interestadual. | Referência não determina regime, benefícios, operação interna, importação ou demais exceções. Exige validação fiscal da operação. |
| Cotação | `backend/app/domain/antt/commercial.py`, `backend/app/services/antt.py` e o endpoint `POST /intelligence/antt/commercial` calculam a formação vinculada ao cálculo ANTT salvo. A interface mostra raio, peso, ICMS do frete, margem e memória da composição. | Não substitui enquadramento fiscal. A premissa soma raio à distância, aplica o gross-up por ICMS e margem e acrescenta o pedágio depois; retorno vazio bloqueia a composição porque a planilha fornecida não define essa parcela. |
| Carga/eixos ANTT | Controles usam o catálogo do endpoint para a data e categoria selecionada. O payload do E2E confirma carga, eixos, tabela e distância enviados. O backend filtra coeficientes pela combinação e testes percorrem as 272 combinações publicadas. | Configuração inexistente na tabela é bloqueada pelo serviço; célula vazia não é interpolada. |
| Vigência ANTT | Manifesto `backend/app/domain/antt/coefficients/2026-09-30.json` revisto contra o registro e ato integral oficiais em 22/10. Importador atualizou somente `confirmed_through` e evidência da mesma versão no Postgres configurado: `SUROC-22-2026`, 272 linhas, 30/09–22/10. Não houve alteração de coeficientes nem migration. | Datas anteriores a 30/09/2026 e posteriores a 22/10/2026 ficam bloqueadas. Confirmação é revisão datada, não certificação da ANTT nem garantia futura. |
| Cenário SC→GO | Com tabela A, Granel sólido, composição convencional, 7 eixos e 1.396 km, o próprio conjunto no banco calcula CCD 8,2316, CC R$ 820,34 e piso R$ 12.311,65; somado ao pedágio R$ 1.143,20: R$ 13.454,85. Calculadora oficial apresenta a mesma fórmula e valor. | Os R$ 12.793,98 informados não são reproduzíveis com os parâmetros descritos. Faltam tipo de carga efetivo, enquadramento de tabela/veículo, retorno/raio de 50 km e premissa sobre o que a distância de 1.396 km inclui. Não foi forçada a fórmula. |
| Valores comerciais de referência | Com piso informado de R$ 12.793,98, pedágio R$ 1.143,20, 37 t, ICMS 7%, margem 5%, ELEVA 4% + 0,925%: transportadora R$ 15.681,81 (R$ 423,83/t) e ELEVA R$ 16.494,15 (R$ 445,79/t). | Referência da transportadora difere R$ 0,01 de R$ 15.681,82 por política de arredondamento intermediário. 4% da Resolução Senado 13/2012 refere-se a bens importados e não é aplicado automaticamente ao serviço de transporte; valores são premissas editáveis. |
| Predição | API e serviço usam catálogo CONAB real local, filtros e backtest temporal. Catálogo: 846 linhas válidas, 22 rejeitadas, 97 rotas, 11 competências observadas entre 2023-11 e 2026-08, com lacunas. Backtest completo: 486 previsões avaliadas por modelo; RLM MAE R$ 22,05/t, RMSE R$ 28,51/t, MAPE 9,86%, R² 0,9169. UI diferencia histórico, backtest e previsão operacional desativada. | Série mensal de pesquisa, não fretes contratados; não contém produto, veículo/eixos, volume nem horário de publicação. Não sustenta cotação operacional. Screenshot citado no pedido não estava anexado. |
| Chatbot | `ChatLauncher.tsx` e CSS: ícone novo, diálogo rotulado, botão de área ampla, layout móvel com rolagem independente, foco no fechamento, foco restaurado e Escape. Spec de chat validou abrir/fechar, foco, Escape e persistência de conversa. | IA externa segue opt-in e depende de configuração Groq, separada das consultas PROA. |

## Validação executada

- Backend: `pytest -q` — **205 passed, 1 skipped**.
- Backend lint: `ruff check app tests` — **All checks passed**.
- Frontend build: `npm run build` — **passou**; Vite reportou aviso de chunk principal acima de 500 kB.
- Frontend lint: `npm run lint` — **passou**.
- E2E relevante: `tests/intelligence.spec.ts` e `tests/prospecting-chat.spec.ts` — **3 passed**.
- E2E completo: **95 passed, 6 failed** na execução completa. Os dois casos deste escopo foram corrigidos e passaram isoladamente. Restaram quatro falhas fora do módulo revisado: revisão do Bid não encontra o título esperado por `quotation-volume.spec.ts`; três cenários de CEP/cadastro tentam editar o campo `Código` que a interface renderiza como somente leitura. Requerem triagem própria antes de aceite total.
- Banco de desenvolvimento conectado: persistência da versão e contagem confirmadas por consulta; cálculo puro com os coeficientes carregados do PostgreSQL retornou os valores acima. O E2E do navegador usa interceptação Playwright para cenários determinísticos; não prova fluxo autenticado de usuário Embarcador em produção.
- Estado do repositório: alterações locais sem commit; sem migration de produção e sem deploy.

## Bloqueios para aceite total

1. Anexar a captura referida para reproduzir a falha visual original e esclarecer o raio de 50 km, o tipo de carga e o enquadramento usado na cotação de referência.
2. Executar a validação ponta a ponta autenticada com perfil Embarcador no ambiente-alvo e conferir a cotação gravada após aprovação dos parâmetros fiscais pela área responsável.
3. Investigar as quatro falhas E2E fora deste escopo e repetir a suíte completa.
4. Validar fonte e cobertura ANTT novamente na data real da próxima operação; a cobertura aqui confirmada encerra em 22/10/2026.
