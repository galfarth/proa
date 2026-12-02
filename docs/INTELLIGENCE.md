> Atualização de 29/10/2026: o simulador ANTT aceita cotações futuras com `purpose=QUOTE_SIMULATION`, usando os coeficientes conhecidos e aviso persistente de revalidação. O modo padrão da API continua exigindo data conferida. Limites de início/fim conhecidos são respeitados nos dois modos. Esta regra substitui os bloqueios gerais por data descritos nas revisões históricas abaixo. Ver validação atual.

# Inteligência — implementação em 08/10/2026

Atualização de 29/10/2026: foi implementada a estimativa da próxima competência da pesquisa mensal CONAB, com base real persistida, baseline/RLM/SVR/MLP, validação temporal e API/interface autenticadas. Consulte a entrega e limitações atuais. Essa funcionalidade é distinta da previsão operacional por viagem, que continua sem validação. As seções datadas abaixo registram a evolução anterior.

## Piso ANTT

Fonte exclusiva: ANTTlegis, Portaria SUROC nº 22 de 28/09/2026.
Vigência 30/09/2026; diesel S10 de referência R$ 7,33/l.
`backend/app/domain/antt/coefficients/2026-09-30.json` guarda URL oficial,
hash do HTML e 272 combinações publicadas nas tabelas A/B/C/D.
A página oficial repete D; conferiu-se igualdade antes de remover a duplicação.
Células vazias não são zero e são rejeitadas. Nenhum coeficiente é obtido de IA.

`POST /intelligence/antt/calculate` usa Decimal, exige tabela/carga/eixos,
data, distância, veículo e confirmação. Retorna CCD, CC, memória, total,
fonte e vigência. `GET /intelligence/antt/coefficients` alimenta os selects.
O resultado não inclui automaticamente pedágio/outras parcelas nem prevê mercado.
A distância é rodoviária confirmada; nunca calculada em linha reta.
Os coeficientes estão versionados, não existe atualização silenciosa online.

## Preparação preditiva

Arquivo oficial: `backend/app/ml/data/raw/fretes_historicos.csv`.
Não foi criado dataset de treinamento de demonstração. Dados e artefatos ficam
fora do Git. O treinamento é local: `python -m app.ml.training.train` no backend.

Schema em `app/ml/schemas/dataset.py`: campos exigidos pelo TCC, valores finitos
positivos, eixos inteiros, UF, datas e coerência total/volume/preço-t (1% ou R$0,02).
CSV usa nomes ingleses, data ISO e ponto decimal. Linhas inválidas são registradas
por número; duplicatas exatas são removidas. Não se preenche target ausente.

Split temporal por datas distintas 60/20/20; nenhuma data atravessa partições.
Mínimo técnico inicial de 30 registros, 10 datas e duas observações por partição;
esses mínimos apenas permitem executar o protocolo e não garantem validade
estatística. Escalas e codificação categórica ajustadas exclusivamente em TRAIN.
Features não incluem frete total, identidade da transportadora ou target derivado.
Preço diesel e SIFRECA são opcionais no schema, mas não entram sem revisão de sua
disponibilidade histórica no instante da previsão (prevenção de vazamento).

Candidatos: baseline mediana, Regressão Linear Múltipla, SVR e MLP.
Seleção por menor MAE de VALIDATION, desempate RMSE. TEST é posterior e usado
somente para relatório final MAE/RMSE/MAPE percentual/R² de todos os candidatos.
Nenhum vencedor é escolhido antes do treino. Hyperparâmetros iniciais explícitos
no código; comparação final e ajustes metodológicos dependem do histórico real.

Artefato imutável por versão, model card, hash CSV, contagens, períodos, features,
métricas, versão sklearn e data UTC. Manifesto só muda após gravar ambos arquivos.
Apenas artefatos locais confiáveis podem ser carregados; não há upload de pickle.

`GET /intelligence/predictions/status`, `POST /intelligence/predictions`:
MODEL_NOT_TRAINED sem artefato; INSUFFICIENT_DATA fora do domínio observado;
READY quando existe modelo e consulta válida. Confiança/intervalo não calibrados
ficam ausentes, sem inventar faixas ou percentuais. Referência de mercado e Piso
ANTT ficam separados da previsão PROA.

## Próximos blocos obrigatórios

Prospecção, Chatbot, Empresa CARRIER, administração essencial, agregados finais
e E2E integral continuam no escopo. Ausência do dataset só condiciona treino e
avaliação final, não bloqueia os demais blocos. Não declarar PROA concluído.

## Prospecção e Chatbot

`GET /prospecting` filtra histórico autorizado; origem/destino, produto, veículo,
capacidade histórica, UF textual e disponibilidade registrada. Não presume
cobertura cadastrada nem capacidade atual. `POST /bids/{id}/invitations` persiste
convite idempotente em `bid_carriers`, com autorização e prazo no backend.

`POST /chat/messages` exige empresa/filial, valida membership e interpreta intents
fixos. Reutiliza listagens autorizadas, nunca aceita SQL. Suporta os dez intents
mínimos, exemplos e desconhecimento explícito. Histórico em memória da sessão.
Frame 145:7607 contém conteúdo de Pendência com nome Chatbot: a implementação
preserva composição de conversa/painel lateral e remove ações de resolver
Pendência que não correspondem ao módulo. Não fabrica IA/score/OTIF.

Empresa CARRIER mantém cobertura por UF e veículos por ID. Prospecção combina
esses dados comerciais declarados com histórico autorizado da filial. Sem
histórico, não inventa capacidade nem número de operações; filtros de rota,
produto, capacidade e disponibilidade exigem evidência operacional existente.

## Assistente opcional Groq — 16/10/2026

Groq é o provedor externo principal, com `openai/gpt-oss-20b`. A opção explícita
“Usar Groq” envia somente a mensagem atual para orientação geral. Consultas
operacionais reconhecidas continuam nos serviços internos autorizados, mesmo
com a opção marcada. Nenhum registro, contexto de empresa ou histórico é anexado.
A IA não recebe SQL, ferramentas de mutação ou acesso ao banco.

Configuração exclusiva do backend: `GROQ_API_KEY` no `backend/.env` ignorado pelo
Git; `GROQ_MODEL=openai/gpt-oss-20b`, `GROQ_MAX_COMPLETION_TOKENS=1024`,
`GROQ_TIMEOUT_SECONDS=7`, `GROQ_REQUESTS_PER_MINUTE=5` por usuário e
`GROQ_DAILY_REQUEST_LIMIT=100` por processo. Limites em memória reiniciam com o
servidor; múltiplos workers exigem contador compartilhado. Mensagens limitadas a
1500 caracteres. Histórico local de até 30 interações, limpo ao trocar contexto.

Não há retry automático, fallback OpenAI ou configuração de cobrança automática.
Chave ausente, timeout, autenticação recusada, limite HTTP 429 e respostas
incompletas retornam orientação amigável; consultas internas permanecem disponíveis.
Logs não incluem chave, prompt, resposta ou corpo do erro externo. Não se promete
retenção zero pelo provedor. A franquia gratuita é controlada pela conta Groq.

Referências oficiais: [Chat completions](https://console.groq.com/docs/api-reference)
e [modelo GPT OSS 20B](https://console.groq.com/docs/model/openai/gpt-oss-20b).

Validação: 13 testes específicos; suíte backend 140 aprovados e 1 ignorado;
frontend 95 aprovados; build, lint e Ruff aprovados. Chamada real em 16/10/2026 via serviço `guidance`: HTTP 200,
`AI_GUIDANCE`, fonte `GROQ`, modelo `openai/gpt-oss-20b`. Foi enviada apenas
pergunta genérica sobre embarcador e transportadora, sem registros empresariais.
Nenhum erro de autenticação ou limite nessa tentativa; isso não determina a
franquia restante da conta. Nenhuma cobrança automática foi configurada.

Histórico: a tentativa anterior com OpenAI retornou HTTP 429
`credit_balance_exhausted`. Essa integração foi substituída pelo Groq e não é
utilizada como fallback, mesmo que variáveis OPENAI legadas existam no ambiente.

## Consultas contextuais — 16/10/2026

Groq interpreta mensagens não reconhecidas quando o usuário marca o consentimento.
Retorna código de consulta permitido ou orientação geral. O backend rejeita
planos malformados/campos adicionais e reutiliza serviços autorizados. Empresa,
filial e permissões nunca vêm do modelo. Não há SQL livre, operações de escrita
ou chamada de retorno com registros da empresa ao modelo.

Cobertura: demandas abertas, Bids da semana, contratos ativos, faturas divergentes
ou aguardando auditoria, CT-es divergentes, pendências críticas, propostas
selecionadas, resumo operacional/financeiro mensal e direcionamento ANTT/prospecção.
Parâmetros regulatórios e rota exigem informação explícita. Não promete responder
a consultas fora dessa cobertura. A interface identifica a consulta interpretada.

“Explique a fatura FAT-...” consulta composição e, para SHIPPER, evidências da
última auditoria. CARRIER não recebe auditoria interna. Resumo financeiro usa
o serviço do dashboard e não confunde faturado com pago.

Validação real: pergunta sobre acordos vigentes interpretada pelo Groq retornou
dois contratos autorizados; FAT-2026-000002: R$ 51.840,00, diferença zero e
última auditoria sem verificações reprovadas. Captura em
`validation/intelligence/chat-contextual-real.png` (removido; disponível no histórico do Git); API, Auth e banco reais.

### Dúvidas de uso com conhecimento do produto — 02/12/2026

Com a opção marcada, o Groq também orienta o uso do PROA (“como envio uma
proposta?”, “onde cadastro um armazém?”, “o que é o piso ANTT?”). As instruções
de sistema incluem conhecimento estático do produto em
`backend/app/services/chat_knowledge.py`: fluxo Demanda → Pendência, menus e
botões do perfil autenticado (Embarcador ou Transportadora, nunca os dois) e
conceitos como piso ANTT × estimativa de mercado. Esse texto é documentação
pública: não contém registros, nomes de empresa, valores nem histórico; o Groq
continua recebendo apenas a mensagem atual. Perguntas de uso vão à IA mesmo que
uma palavra coincida com uma consulta local; perguntas sobre os registros do
usuário (“quantas faturas tenho vencidas?”) nunca recebem resposta geral e
seguem para a consulta PROA autorizada. A resposta da IA traz atalhos apenas
para telas do próprio perfil e um aviso de que não consultou registros. O
consentimento segue explícito por mensagem: a caixa “Usar Groq nesta mensagem”
ou as sugestões marcadas com ✦. Sem chave do Groq, a resposta é
`AI_UNAVAILABLE` e as consultas locais continuam funcionando.

### Ajuste de linguagem e consistência com o painel — 06/11/2026

No perfil SHIPPER, “ofertas”/“propostas recebidas” consulta as propostas enviadas
por transportadoras às demandas da empresa/filial ativa; não é tratado como Bid.
“Demandas abertas” inclui rascunhos e cotações ativas, seguindo o mesmo cálculo
de `open_demands` do dashboard. O Groq continua opcional por mensagem e só
interpreta perguntas não reconhecidas; a busca de registros é sempre feita pela
API PROA com autorização de perfil, empresa e filial. A interface explicita
quando o Groq interpretou uma pergunta e esclarece que registros não são enviados
ao provedor.

## ANTT — revisão oficial de 17/10/2026

Coeficientes no PostgreSQL, SUROC 22/2026 integral, cinco cenários confrontados
com a calculadora oficial. Origem/destino, contexto, data e fonte rodoviária
obrigatórios; memória/histórico com versão/hash. Confirmação até 17/10/2026.
Importação, limites de vigência, DOU e atualização documentados em
`backend/app/domain/antt/README.md` e `docs/validation/antt-official/REPORT.md` (removido; disponível no histórico do Git).

### Verificação de procedência antes do treinamento (17/10/2026)

O arquivo `backend/app/ml/data/raw/fretes_historicos.csv` continua ausente. Sua
chegada condiciona somente o treinamento/avaliação final, não os demais módulos.
Antes de treinar, executar no backend:

```
.venv/bin/python -m app.ml.preprocessing.review
.venv/bin/python -m app.ml.training.train
```

Além do CSV, fornecer `fretes_historicos.source.json` no mesmo diretório, com:
`dataset_sha256`, `source_description`, `source_reference`, `usage_authorization`,
`reviewed_by`, `reviewed_at` (ISO), `observation_unit: "SHIPMENT"`, `synthetic: false`.
A declaração deve refletir revisão humana real; não preenchemos uma procedência
fictícia. O hash vincula a revisão aos bytes efetivamente usados. O pipeline não
treina com procedência ausente/divergente, linhas inválidas, datas históricas
futuras ou histórico temporal insuficiente. O relatório lista números de linhas,
contagem de duplicatas e partições, sem imprimir registros empresariais.

Publicações agregadas da Conab ou de outras fontes podem servir como referência
de mercado, mas não equivalem automaticamente a viagens individuais com volume,
eixos e características exigidas pelo schema. Não inferir campos ausentes para
forçar treinamento. `READY_FOR_TRAINING` é resultado do preflight, não significa
modelo treinado; somente o model card persistido após treino contém `READY`.

## Experimento CONAB — 19/10/2026

CSV real recebido e preservado sem alteração em `backend/app/ml/data/raw/fretes_historicos.csv`.
Documento `PROA_FONTE_E_LIMITACOES_ATUALIZADO.md` copiado para a mesma pasta,
com hash registrado. Ambos permanecem locais/ignorados pelo Git. Não são viagens:
são pesquisas mensais de preços. `observation_date` mapeia para `date`, preservando
a resolução mensal; `freight_per_ton_brl` mapeia para `freight_per_ton` em R$/t.

Adaptador `preprocessing/conab.py` valida municípios/UF contra cópia IBGE,
rota+competência, unidade, fonte, tipos e ranges. Das 868 linhas, 846 foram usadas
e 22 rejeitadas por referências municipais não resolvidas (Colinas/TO e
Miritituba/PA), sem renomear ou imputar. Arquivo bruto e notas são preservados.
A conferência amostral independente abrangeu 11 preços da rota Irecê/BA→São Paulo/SP
em quatro PDFs oficiais; não constitui auditoria integral das 868 transcrições.

Reutiliza `training.train.candidates` para baseline mediana, RLM, SVR e MLP.
Apenas origem/destino/UF, distância, mês e ano são features. Produto, embalagem,
veículo, eixos e volume ausentes não foram fabricados. Split temporal: 454 treino,
171 validação e 221 teste; preprocessing ajustado somente no treino.
RLM teve menor MAE de validação (15,58 R$/t); no teste MAE 26,82 R$/t.
Não há validação em rotas inéditas no teste, intervalo calibrado ou evidência de
prontidão produtiva. MLP piorou no teste; nenhum modelo foi promovido.

Execução real (a partir de backend; para repetir use outro diretório de saída):
```sh
.venv/bin/python -m app.ml.training.conab_exploration \
  --dataset app/ml/data/raw/fretes_historicos.csv \
  --municipalities app/ml/data/raw/ibge_municipalities.json \
  --evidence ../docs/validation/final-acceptance-2026-10-19/conab-source-review.json \
  --output app/ml/artifacts/conab-exploratory-20261019-reviewed
```

Modelos locais em `artifacts/conab-exploratory-20261019-reviewed/`, com model card,
versão, seed, hashes, partições, métricas e erros por rota/faixa. Nenhum `current.json`
foi criado. Serviço operacional permanece MODEL_NOT_TRAINED; CLI experimental
retorna EXPLORATORY_ONLY, com fallback INSUFFICIENT_DATA fora do domínio.
Resultados, procedência e limites em `validation/final-acceptance-2026-10-19/`.

### Diagnóstico complementar CONAB — 19/10/2026

RLM preservada como candidata exploratória. Três testes com rotas totalmente
excluídas do treino deram MAE 38,63–42,37 R$/t, e cinco janelas expansivas deram
14,21–26,22 R$/t. Ver `validation/final-acceptance-2026-10-19/ml-additional-diagnostics.json`.
Não são intervalos de confiança. Preprocessing só no treino, sem target/fonte
como feature. Publicações retrospectivas impedem alegar backtest point-in-time
sem datas de disponibilidade dos registros. Aceite acadêmico do experimento e
homologação produtiva são distintos; nenhuma promoção foi realizada.

## Painel acadêmico retrospectivo — 19/10/2026

A tela de análise preditiva agora exibe métricas validadas do experimento CONAB enquanto o serviço de estimativa por operação continua retornando `MODEL_NOT_TRAINED`. O resumo versionado em `backend/app/ml/evaluation/conab_experiment_summary.json` contém contagens, partições temporais, métricas dos quatro candidatos, diagnóstico de rotas inéditas e limitações. Não contém linhas de teste individuais e não habilita inferência.

A comparação numérica com o piso ANTT não é apresentada: o conjunto de teste tem competências até agosto/2026, mas a tabela persistida confirmada começa em 30/09/2026; também faltam classificação ANTT e eixos no levantamento CONAB. A interface calcula o piso para a operação atual separadamente e explica por que a diferença entre valores não é metodologicamente válida. Métricas retrospectivas não são previsão do preço da operação digitada.

## Central interativa de inteligência — 19/10/2026

Na interface, a página de análise preditiva consulta a base CONAB revisada e permite filtrar competências, origem/destino dependentes e faixa de distância. `GET /intelligence/experiments/backtest` executa avaliação expanding window nas competências realmente observadas: mínimo de cinco competências e 30 registros no treino por dobra. Em cada ajuste, o pipeline existente é reajustado exclusivamente com linhas anteriores à competência testada. Retorna predições de baseline, RLM, SVR e MLP, MAE/RMSE/MAPE/R², contagens, competências, lacunas, cobertura de rotas, histograma, fonte por observação e hash do CSV. Filtros que deixam menos de duas competências avaliáveis retornam `INSUFFICIENT_DATA`. Versão do protocolo: `rolling-origin-1`. O exportador baixa CSV das observações de teste do algoritmo selecionado; não altera nem grava o dataset de origem.

Essa experiência é uma avaliação retrospectiva exploratória, não demonstra previsões futuras operacionais. A CONAB publica pesquisa mensal, há somente 11 competências esparsas e não há timestamp de disponibilidade. Horizonte diário e mensal de 7 dias a 24 meses fica desabilitado. Não se exibem intervalos de incerteza porque não foram calibrados. O formulário de previsão por operação continua em `MODEL_NOT_TRAINED`; RLM permanece candidata exploratória, sem promoção para produção. A série também não é comparada numericamente ao piso ANTT: nela faltam categoria/eixos e não existe sobreposição de período com a única versão regulatória persistida.

O Piso ANTT mantém cálculo e auditoria independentes. A tela lista somente versões persistidas, vigência, data de confirmação, origem oficial, hashes e quantidade de coeficientes. Selecionar uma data exige coeficiente confirmado para aquele dia; não há preenchimento de lacunas com outra vigência nem atualização automática. Atualmente existe uma versão em `antt_versions`: SUROC 22/2026, 272 coeficientes, vigente desde 30/09/2026 e confirmada até 19/10/2026. `POST /intelligence/antt/distance-curve` usa os mesmos coeficientes persistidos e Decimal para comparar distâncias com a fórmula-base aplicável; exclui retorno vazio obrigatório e pedágio, que continuam sendo apresentados separadamente no cálculo completo. `POST /intelligence/antt/category-curve` compara apenas combinações carga/eixos publicadas; C/D ficam omitidas sem confirmação de alto desempenho. A legenda esclarece que as categorias representam configurações distintas, sem declarar equivalência operacional. A memória do cálculo completo também mostra a composição de CCD × distância, CC, retorno e pedágio. As curvas ANTT não são pesquisa de preço de mercado.

Validação desta entrega: `backend/.venv/bin/pytest tests/test_intelligence.py -q` (6 aprovados), Ruff check/format; `frontend/npm run build`, `npm run lint` e o Playwright `tests/intelligence.spec.ts` (1 aprovado). O teste visual usa respostas mockadas para verificar navegação, filtros, backtest, exportação, composição e memória ANTT; as capturas 1600/1366/1024/768 estão em `docs/validation/intelligence-central/` (removido; disponível no histórico do Git). O teste backend executa o backtest com o CSV local vinculado ao relatório de procedência e calcula cenários ANTT no banco de teste. A validação não usa a base operacional de clientes nem constitui homologação estatística ou certificação pela ANTT. Métricas exatas e ressalvas desta execução constam em `docs/validation/intelligence-central/REPORT.md` (removido; disponível no histórico do Git).

## Central de Inteligência — padronização e experiência (20/10/2026)

A interface de operação agora consulta municípios pela API autenticada do FastAPI,
que obtém e mantém em cache diário o cadastro oficial IBGE Localidades. A busca
mostra código IBGE e município/UF; erro do provedor mantém o formulário sem
seleção confirmada e explica que o cadastro não está disponível. Uma rota salva
só preenche origem e destino depois de conferir cada município com o IBGE.
Distância da rota pode ser reutilizada, com a fonte exibida; editar os extremos
limpa a rota e a distância para impedir combinação incompatível.

A calculadora ANTT conduz por transporte, enquadramento, cálculo e resultado.
Usuário informa cidade/UF, data, distância rodoviária e a fonte dessa distância;
classifica explicitamente a carga pela lista oficial da versão escolhida; informa
se contratou composição completa ou unidade de tração; e confirma ou rejeita os
requisitos de alto desempenho. O frontend deriva A/B/C/D e o backend rejeita
divergências entre tabela, composição e modalidade; só lista eixos publicados.
Troca de parâmetros invalida
confirmações anteriores. A versão única disponível continua limitada a
30/09/2026–19/10/2026; data sem cobertura é bloqueada.

Pedágio passou a ser um valor explícito, sem default zero. A escolha de retorno
vazio e seu motivo também é explícita; distância de retorno só é informada quando
a hipótese aplicável foi escolhida. O número em destaque `minimum_freight` é o
piso por viagem sem pedágio; o retorno normativamente obrigatório compõe esse
piso. `total_with_additions` mostra o piso acrescido apenas do pedágio informado.
O cálculo usa Decimal e arredonda cada componente monetário para centavos com
ROUND_HALF_UP. Pedágio aparece separadamente na memória e nos gráficos da
composição. O campo do cálculo antigo continua legível sem somar pedágio ao piso
apresentado como resultado.

A análise CONAB exibe procedência, hash integral da base, documentos oficiais,
UFs cobertas, competências disponíveis e ausentes, motivos das 22 rejeições,
atributos não coletados e unidades. Para filtro por rota, catálogo informa
observações/competências e a interface explica quando o histórico é insuficiente.
Cada linha avaliada preserva competência, preço observado, estimativa do
experimento e link à publicação de origem. Métricas têm rótulos em português e
explicação em R$/t. A base é pesquisa mensal CONAB, não fretes contratados;
não há produto/embalagem, volume, veículo, eixos ou instante de publicação.
Horizontes futuros permanecem desabilitados e não se compara numericamente a
série CONAB com piso ANTT sem unidade, período e enquadramento compatíveis.

O valor por rota só é sinalizado como elegível ao backtest quando atinge o mínimo
técnico local (31 observações e 6 competências). Esse limiar habilita o protocolo
exploratório, não comprova representatividade nem confiabilidade operacional.
RLM, SVR, MLP e baseline permanecem resultados retrospectivos exploratórios;
nenhum modelo foi promovido e não existe faixa de incerteza calibrada.

Fontes consultadas: [API de Localidades IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/municipios),
[Política Nacional de Pisos Mínimos — ANTT](https://www.gov.br/antt/pt-br/assuntos/cargas/politica-nacional-de-pisos-minimos-de-frete),
[perguntas e respostas oficiais ANTT](https://www.gov.br/antt/pt-br/assuntos/cargas/ciot-para-todos-1/perguntas-frequentes/perguntas-e-respostas).
O PROA não é homologado ou certificado pela ANTT.

Validação desta rodada: relatório detalhado em
`docs/PROA_INTELIGENCIA_PADRONIZACAO_ACEITE.md` (removido; disponível no histórico do Git) e capturas responsivas em
`docs/validation/intelligence-central/` (removido; disponível no histórico do Git). Capturas e Playwright usam respostas
controladas, não representam consultas nem gravações operacionais. Nenhum teste
foi gravado no Supabase hospedado, pois o `DATABASE_URL` local aponta para uma
instância Supabase hospedada e não há ambiente de homologação separado declarado.

A confirmação documental armazenada chega a 19/10/2026. Em 20/10, a página oficial consultada ainda apresenta a Portaria SUROC nº 22/2026, mas isso não substitui busca exaustiva de atos posteriores no DOU/ANTTlegis; por isso o sistema continua bloqueando cálculos em 20/10 e datas seguintes.

## Prospecção — estado de 30/10/2026

O fluxo revisado carrega a demanda automaticamente, consulta evidências e permite
convites persistidos no Bid. Combina cobertura comercial e capacidade sem usar
cobertura de teste. `history_only` limita ao histórico da filial e `q` pesquisa
nome/CNPJ/RNTRC. `include_unconfirmed` distingue potenciais com dados de
capacidade/período desconhecidos; a interface explicita essas pendências.
Produto/município não são deduzidos da UF e RNTRC em snapshot não é situação atual.
Sem percentuais de aderência, homologação ou economia fabricados.
Ver implementação, testes e limitações.
