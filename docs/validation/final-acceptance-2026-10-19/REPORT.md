# Aceite técnico — 19/10/2026

## Resultado consolidado

**BLOQUEADO para aceite integral**, com validação técnica local aprovada. Não houve deploy, pagamento, emissão fiscal ou promoção do modelo a produção.

| Pendência | Resultado | Evidência e limite |
|---|---|---|
| Novo E2E financeiro | APROVADO em desenvolvimento real | `financial-real.json`, `integrity-and-environment.json`, screenshots. API FastAPI, autenticação e PostgreSQL reais; XMLs acadêmicos sanitizados, não documentos emitidos fiscalmente. |
| Convites | BLOQUEADO POR CREDENCIAL/ACESSO | Implementação e testes automatizados passaram. `SUPABASE_SERVICE_ROLE_KEY` ausente. Nenhum envio/recebimento/aceite real alegado. |
| ML | APROVADO exploratório; produção BLOQUEADA | `conab-source-review.json`, `ml-results.json`; quatro modelos efetivamente treinados. Cobertura temporal esparsa, sem atributos operacionais e sem validação de rotas novas. |
| ANTT | APROVADO no intervalo confirmado | `antt-review.json`, `antt-db-verification.json`: 272 coeficientes confrontados com publicação oficial, sem diferenças. Datas fora da cobertura bloqueadas. |
| Aceite consolidado | BLOQUEADO | Checks técnicos passaram; convite real e capacidade preditiva operacional não comprovados. |

## Financeiro real

Variante executada por chamadas à API dentro das sessões autenticadas do navegador, com inspeção das telas finais. Não foi um roteiro exclusivamente de cliques nem um teste mockado. Uma proposta real neste cenário; concorrência/múltiplas propostas cobertas pelos testes automatizados.

DEMO FINAL: Joinville/SC → Itajaí/SC, 96 t, R$ 540/t. Demanda `d53ed9e6-47db-46ea-8456-b11dbba47f33`; Bid `085867c5-b310-438a-a47a-cd1ce31b9228`; proposta `099dd921-7971-4b78-8991-780770ee4582`; seleção `156ca9c2-bed7-4c85-a367-9cd7bfb18b21`; contrato `ec9e536f-748e-4e2f-84a3-02a96fe24e2a` ativado e posteriormente completado pelo consumo dos 96 t.

Fatura **FAT-2026-000003**, ID `826d17ff-a0a7-429c-92f5-ea623f3f0fd2`: dois XMLs de 48 t, R$ 26.000 + R$ 25.920 = R$ 51.920. Auditoria detectou R$ 80 de diferença e bloqueou aprovação. Pendência `703d3472-94e5-4aeb-96f5-03d33446611e` criada. Embarcador devolveu com motivo; Transportadora removeu o documento da composição, importou substituto de R$ 25.920 referenciando o original, recompôs e reenviou R$ 51.840. Pendência assumida/resolvida com justificativa. Reauditoria `a71c7757-79aa-4cd5-a427-2fb12b4ffa72` encontrou diferença zero; aprovação explícita resultou em `APPROVED_FOR_PAYMENT`.

Original de R$ 26.000 permanece `SUBSTITUTED`; auditoria anterior continua `DIVERGENT`, R$ 80; responsáveis, datas e motivos preservados. Não se editou artificialmente o valor do CT-e nem o contrato. FAT-2026-000002 anterior permaneceu aprovada. Carrier recebeu 403 em comparação, auditoria e demanda do Shipper. Consultas PostgreSQL confirmaram vínculos de empresa/filial/contrato e soma dos dois documentos finais. Testes de isolamento adicionais integram a suíte.

Dados demo retidos para rastreabilidade; nenhuma exclusão financeira. Arquivos temporários não foram versionados. XMLs desta rodada são fixtures acadêmicas sanitizadas, não envio SEFAZ.

Correção encontrada: verificações aprovadas mostravam títulos como “Rota divergente”. `audit_explanations.py` agora retorna títulos positivos e orientação consistente com devolução; regras financeiras não foram alteradas. Teste em `test_audit_labels.py`.

## ML e procedência

Documento fornecido copiado sem alteração para `backend/app/ml/data/raw/PROA_FONTE_E_LIMITACOES_ATUALIZADO.md`; CSV e snapshot IBGE também locais/ignorados pelo Git. Hashes e conciliação documental em `conab-source-review.json`. Revisão independente: 11 observações de uma rota em quatro PDFs oficiais CONAB; não é conferência exaustiva das 868 linhas.

868 linhas importadas, 22 rejeitadas por município/UF não reconhecido exatamente no catálogo (Colinas/TO e Miritituba/PA), 846 utilizadas, 97 rotas aceitas; zero duplicatas. Não foi inventado município para localidades/abreviações. Mapeamento: `observation_date` → `date`, `freight_per_ton_brl` → `freight_per_ton`. Dia 01 significa competência mensal. Todas as colunas e fontes são preservadas no processamento; produto, embalagem, veículo, eixos e volume vazios não foram fabricados nem usados como features.

Features: cidades/UF de origem e destino, distância, mês e ano. Target R$/t de levantamento CONAB, não preço de CT-e contratado. Preprocessing ajustado somente no treino. Seed 42; seleção por MAE de validação, desempate RMSE. Teste não usado na escolha.

| Partição | Linhas | Competências | Faixa R$/t |
|---|---:|---|---|
| Treino | 454 | 2023-11; 2024-10/11; 2025-01/08/10 | 46,67–530 |
| Validação | 171 | 2025-11/12 | 55,33–480 |
| Teste | 221 | 2026-01/07/08 | 76,40–520 |

| Modelo | MAE validação | MAE teste | RMSE teste | MAPE teste | R² teste |
|---|---:|---:|---:|---:|---:|
| Mediana baseline | 71,86 | 80,11 | 110,15 | 32,38% | -0,1403 |
| RLM | 15,58 | 26,82 | 33,38 | 10,88% | 0,8953 |
| SVR | 19,93 | 28,74 | 34,82 | 14,69% | 0,8861 |
| MLP | 17,85 | 58,16 | 64,76 | 28,37% | 0,6059 |

RLM selecionada apenas exploratoriamente. Dois treinamentos reproduziram métricas idênticas. Erros por rota/faixa constam no JSON. Todas as rotas de teste já estavam no treino; 11 competências esparsas não demonstram generalização futura. Sem faixa de confiança inventada. Smoke local de inferência passou e distância fora do domínio foi recusada. Artefatos locais em `conab-exploratory-20261019-reviewed`, sem `current.json`; serviço operacional permanece `MODEL_NOT_TRAINED`.

Reprodução (backend; usar diretório de saída novo):

```sh
.venv/bin/python -m app.ml.training.conab_exploration \
  --dataset app/ml/data/raw/fretes_historicos.csv \
  --municipalities app/ml/data/raw/ibge_municipalities.json \
  --evidence ../docs/validation/final-acceptance-2026-10-19/conab-source-review.json \
  --output app/ml/artifacts/conab-reproducao
```

## ANTT

| Ato | Aplicação identificada | Cobertura no PROA |
|---|---|---|
| Resolução 6.084/2026, 16/07, publicação 17/07 | Alteração do Anexo II | Histórico anterior não importado nesta rodada; cálculo bloqueado |
| Portaria SUROC 20/2026, 20/07 | Parâmetros da metodologia | Não tratada como tabela independente de CCD/CC |
| Portaria SUROC 22/2026, 28/09, publicação 29/09 | Coeficientes vigentes desde 30/09; diesel R$ 7,33 | 30/09–19/10/2026, A=78, B=58, C=78, D=58 |

URLs oficiais e hashes estão em `antt-review.json` e `antt-db-verification.json`. Conferidos ANTTLegis (11 atos SUROC de 2026) e cronologia oficial; não encontrado ato posterior modificador nas fontes consultadas. Acesso direto ao DOU falhou com `RemoteProtocolError`; confronto foi feito com publicação ANTTLegis. Calculadora externa não foi repetida nesta rodada. Não se alega homologação ANTT nem garantia de monitoramento futuro.

Importação controlada atualizou somente confirmação até 19/10, sem alterar os 272 coeficientes. Antes de 30/09 e depois de 19/10 permanecem bloqueados; testes incluem 29/09, 30/09, 18/10, 19/10, 20/10 e 2027. Não houve migration nova.

## Checks executados

| Comando | Resultado desta rodada |
|---|---|
| `backend/.venv/bin/pytest -q --tb=short` (no backend: `.venv/bin/pytest`) | 187 passed, 1 skipped, 2 warnings |
| `PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_remote_quotation.py -q --tb=short` | 1 passed, PostgreSQL real; teste opt-in separado |
| `.venv/bin/ruff check app tests` | aprovado |
| `npm run test:e2e -- --reporter=line` | 100 passed na execução completa final |
| `npm run build` | aprovado; aviso de chunk grande preexistente |
| `npm run lint` | aprovado |
| `alembic current`, `alembic heads`, `alembic check` | local/remoto `20261017_0021`; sem operações novas |

Transparência: tentativa `npm test` não existe neste projeto; corrigido para script real. Primeira execução Playwright teve timeout de login (99/100); retry focado passou e repetição completa terminou 100/100, sem enfraquecer teste. Avisos backend são de depreciação, não falhas.

Visual: auditoria aprovada em 1600/1366/1024/768, sem overflow documentado; pendência Carrier resolvida em 1600. Screenshot LIVE Figma 145:6415 consultado, preservada identidade; não se declara nova revisão de todas as telas. `responsive.json` registra URLs, dimensões e ausência de erros capturados.

## Dependências externas restantes

- Configurar privadamente `SUPABASE_SERVICE_ROLE_KEY` no backend e configuração de e-mail/redirect do Supabase; executar envio e aceitação com caixa de teste autorizada. Não colar segredo no chat. Instruções em `../invitations/REPORT.md`.
- Uso preditivo em produção exige histórico mais contínuo/representativo, confirmação de localidades rejeitadas e validação operacional; CSV e procedência já foram recebidos, não estão mais ausentes.
- Normas fora do intervalo confirmado precisam de fonte/importação/revisão antes de liberar cálculo.
- Deploy segue não autorizado e não executado.

## Adendo — homologação funcional separada de produção

Este adendo preserva os resultados anteriores e substitui apenas a classificação
agregada de aceite, conforme solicitação do usuário. Limitação de ML operacional
não bloqueia, por si só, as funcionalidades operacionais já demonstradas.

| Dimensão | Status | Critério e limite |
|---|---|---|
| A. Sistema funcional, escopo operacional demonstrado | APROVADO COM RESSALVA | Fluxo demanda a auditoria/regularização, perfis e demais aceites existentes preservados. Ressalva explícita: onboarding de novas contas ainda sem E2E real. Não significa aceite de todos os itens sem exceção. |
| B. Financeiro | APROVADO | Evidências reais FAT-2026-000003 e histórico anterior mantidos, sem repetir nem executar pagamento. |
| B. Autenticação | APROVADO para contas existentes; convite BLOQUEADO | Autenticação existente preservada. Transporte de chaves/aceite/isolamento testados automaticamente; entrega e primeiro acesso por convite exigem credencial e caixa de e-mail. |
| C. Normativa | APROVADO no intervalo 30/09–19/10/2026 | Sem extensão automática de cobertura, certificação ou novos coeficientes nesta rodada. |
| D. Científica | APROVADO como experimento exploratório documentado | RLM permanece candidata original; novos testes mostram limites de generalização e disponibilidade histórica dos dados. Não equivale a aprovação acadêmica pela banca ou previsão operacional homologada. |
| E. Produção | NÃO LIBERADA | Sem autorização de deploy; convite real pendente, modelo não homologado e cobertura normativa precisa acompanhar a data de uso. |

### Diagnósticos científicos adicionais

Módulo reproduzível `backend/app/ml/evaluation/conab_diagnostics.py`; evidência
`ml-additional-diagnostics.json`. Nenhum artefato/model card anterior foi alterado,
nenhum modelo promovido. Mesmas 846 observações aceitas. Diagnóstico da candidata
RLM e baseline, sem reabrir seleção ou retunar hiperparâmetros.

**Rotas inéditas:** reserva determinística de aproximadamente 20% das rotas por
hash/seed, excluídas de todo o treino. Teste apenas nas competências posteriores
originais, sem sobreposição de rotas. Três recortes declarados, nenhum escolhido
pelo melhor resultado; amostras se sobrepõem entre recortes, não são três ensaios
independentes nem intervalos de confiança.

| Seed | Treino | Teste | MAE baseline R$/t | MAE RLM R$/t | RMSE RLM | R² RLM |
|---|---:|---:|---:|---:|---:|---:|
| 42 | 360 | 50 | 92,20 | 42,37 | 57,06 | 0,673 |
| 43 | 360 | 38 | 114,48 | 38,63 | 44,96 | 0,892 |
| 44 | 358 | 49 | 84,59 | 40,50 | 61,36 | 0,548 |

**Estabilidade temporal:** janela expansiva por competência, sempre treina antes
para avaliar a próxima competência disponível; não se inventam meses ausentes.
MAE RLM: nov/2025 15,02; dez/2025 14,21; jan/2026 21,67; jul/2026 26,22; ago/2026
18,37 R$/t. Esses ajustes são diagnósticos posteriores ao experimento original,
não uma nova estimativa intocada de seleção de modelo.

**Leakage:** zero duplicatas rota/competência; scaler e categorias conferidos
contra treino exclusivamente; target e metadados de fonte fora das features.
Porém treino e teste usam preços retrospectivos publicados em alguns dos mesmos
boletins. Datas exatas de disponibilidade dos registros não existem no dataset.
Portanto a separação por competência NÃO comprova um backtest de previsão em
tempo real; isso exigiria datas de publicação/disponibilidade e cortes as-of.

O modelo pode estudar relações de preço de levantamentos CONAB por geografia,
distância e competência dentro desta base. Não estima com validação operacional
custo por produto/veículo/volume, demanda, atraso, preço contratual garantido,
intervalo de confiança ou piso regulatório.

Reprodução, a partir de backend (saída deve ser um arquivo novo):

```sh
.venv/bin/python -m app.ml.evaluation.conab_diagnostics \
  --dataset app/ml/data/raw/fretes_historicos.csv \
  --municipalities app/ml/data/raw/ibge_municipalities.json \
  --original-card app/ml/artifacts/conab-exploratory-20261019-reviewed/model-card.json \
  --output /tmp/proa-conab-diagnosticos.json
```

### Validação incremental desta continuação

- `.venv/bin/pytest tests/test_invitations.py tests/test_invitation_provider.py tests/test_conab.py tests/test_conab_diagnostics.py tests/test_administration.py -q --tb=short`: **32 passed**, 2 avisos preexistentes.
- `.venv/bin/ruff check app tests`: aprovado após corrigir duas linhas longas.
- Diagnósticos executados efetivamente sobre o CSV real; resultados no JSON.
- Suíte completa/build/lint e E2E financeiro anteriores não repetidos: nenhuma
  alteração frontend, schema, cálculo financeiro ou dependência nesta continuação.
- Compatibilidade secret/legada implementada; configuração privada ausente,
  SMTP/templates/redirect/expiração remotos não inspecionáveis nesta sessão.
  Guia e roteiro de encerramento em `../invitations/REPORT.md`.

Para encerrar a ressalva funcional, comprovar envio/recebimento/aceite/primeiro
login e escopo do convite autorizado. Para encerrar a dimensão científica
exploratória, usar o relatório com suas limitações; não é necessário declarar
produção pronta. A liberação produtiva é um aceite separado e não autorizado.

Frontend incremental: `npm run test:e2e -- tests/invitations.spec.ts --reporter=line`: **2 passed (2.6s)**, com API interceptada, não entrega de e-mail real.


### Encerramento do onboarding real — 19/10/2026

Convite real aceito, conta CARRIER ativa, único vínculo correto de empresa/filial,
log de aceitação e primeiro login posterior confirmados em PostgreSQL/Supabase.
Evidência: `docs/validation/invitations/real-acceptance-20261019.json` (raiz do repositório).
Esta atualização encerra a ressalva de onboarding descrita nas seções anteriores.

- A. Aceite funcional do escopo demonstrado: **APROVADO**.
- B. Financeiro e autenticação, incluindo convite real: **APROVADO**, preservados os limites das evidências documentadas.
- C. ANTT: **APROVADO apenas para 30/09–19/10/2026**.
- D. ML: **experimento exploratório validado**, sem homologação operacional.
- E. Produção: **NÃO LIBERADA**, sem deploy ou promoção de modelo.

Sem repetição das suítes extensas; esta rodada confirmou estado persistido e
login real. Testes negativos de convites e isolamento continuam sendo os
automatizados já registrados. Nenhum pagamento realizado.
