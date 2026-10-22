# Aceite — Central de Inteligência e cálculos (20/10/2026)

Este relatório cobre as alterações implementadas nesta rodada e separa teste
automatizado de integração com serviço externo e teste contra banco hospedado.
Não declara homologação operacional da ANTT ou produção de previsões futuras.

## Melhorias realizadas

| Área | Implementação | Estado / limite |
|---|---|---|
| Municípios | Busca autenticada via FastAPI no catálogo IBGE, com código, cidade/UF, busca por teclado, loading, vazio, erro e retry. Cache do navegador por 24 h e do backend por processo. | Implementado; integração real de leitura ao IBGE verificada. Se IBGE estiver indisponível, não há seleção confirmada. |
| Rota | Ao escolher rota, resolve ambos os locais para municípios IBGE; preenche distância cadastrada e registra sua origem. Ao alterar origem/destino, limpa rota e distância. | Validado no Playwright com API mockada. Não calcula trajeto rodoviário automaticamente. |
| Formulário ANTT | Etapas Rota e carga → Parâmetros → Resultado; entrada manual explícita, fonte da distância, data, municípios oficiais, tipo de carga, eixos e escolhas Sim/Não para composição veicular, alto desempenho e retorno vazio. A/B/C/D deriva das respostas e os eixos seguem os coeficientes aplicáveis. | Backend valida a combinação e mantém confirmações regulatórias, hipótese de retorno, distância de retorno e pedágio separado. Interface alinhada aos campos/fluxo da calculadora oficial, sem reproduzir sua marca. Só há coeficientes da Portaria SUROC 22/2026 confirmados até 19/10/2026. |
| Estimativa por operação | A interface mostra uma orientação acadêmica quando o serviço retorna `MODEL_NOT_TRAINED`/`INSUFFICIENT_DATA`, sem solicitar atributos sem utilidade operacional ou sugerir preço futuro. | O formulário só aparece se o backend reportar modelo `READY`; nesta base revisada não está disponível. |
| Valores adicionais | Pedágio não possui default; usuário informa o valor, inclusive zero após confirmar ausência. Motivo de retorno é escolhido explicitamente; distância só é aceita quando exigida. | Testado em testes backend: campos ausentes falham; pedágio não se soma ao piso em destaque. |
| Resultado/memória | Piso mínimo por viagem separado do pedágio; exibe ida, retorno, pedágio, total com pedágio, fórmula, CCD/CC, versão, hash e fonte. Decimal com ROUND_HALF_UP a centavos. | Reutiliza histórico sem apresentar pedágio como piso. Nenhuma alteração de regra fiscal além do escopo. |
| Histórico CONAB | Catálogo expõe cobertura, UFs, competências, lacunas, motivos de rejeição, documentos e atributos ausentes. Rotas exibem observações/competências e aviso de insuficiência. Gráficos explicam R$/t, selecionam modelos e mostram vínculo de cada previsão à publicação. | Base local validada: 868 linhas recebidas na revisão, 846 aceitas, 22 rejeitadas, 97 rotas aceitas, 11 competências esparsas de 2023-11 a 2026-08; hash preservado no relatório de validação de 19/10/2026. |
| Predição | Backtest retrospectivo mantém RLM, SVR, MLP e baseline. Métricas receberam explicações simples. Filtros de período/distância são validados. Horizontes futuros continuam desabilitados. | Exploratório, não operacional. CONAB não é CT-e/frete contratado e faltam atributos de operação; nenhuma previsão futura ou intervalo é fabricado. |

### Contrato dos principais campos

| Campo | Tipo/unidade | Obrigatório | Origem e validação |
|---|---|---:|---|
| Data da operação | Data ISO na API; calendário no navegador | Sim | Usuário; API exige data com versão normativa coberta. |
| Origem/destino | Município + UF, código IBGE | Sim | API de Localidades do IBGE; sem texto livre selecionado. |
| Distância | Decimal, km | Sim | Rota cadastrada ou entrada humana confirmada; positiva, até 100.000 km. |
| Fonte da distância | Texto curto descritivo | Sim | Rota ou referência conferida; impede alegação de rota calculada pelo PROA. |
| Carga ANTT | Opção publicada pela versão | Sim | Coeficientes versionados; não inferida do produto comercial. |
| Composição/alto desempenho | Seleções e aceite | Sim | Usuário caracteriza a contratação; frontend deriva e backend valida a correspondência A/B/C/D. |
| Eixos | Lista da combinação | Sim | Coeficientes ANTT da tabela/carga/data. |
| Retorno vazio | Decisão + motivo; distância Decimal/km quando aplicável | Sim | Confirmação do usuário; API rejeita combinação incompleta e carga conteinerizada sem retorno. |
| Pedágio | Decimal/R$ | Sim | Usuário informa valor real; nenhum zero automático. Exibido fora do piso. |
| Pesquisa CONAB | R$/t por rota/competência | Consulta | Dataset revisado e links da fonte; filtros só oferecem cobertura existente. |
| Horizontes futuros | Lista indisponível | — | Bloqueados por frequência mensal esparsa e ausência de instante de publicação. |

## Ajuste de formulário — 21/10/2026

A etapa de parâmetros foi reorganizada para se aproximar do formulário público
da [Calculadora de Piso Mínimo da ANTT](https://calculadorafrete.antt.gov.br/):
tipo de carga, número de eixos, composição veicular, alto desempenho e retorno
vazio com respostas Sim/Não, além de distância e data informadas na etapa da
rota. Quando o retorno vazio é indicado, o formulário pede hipótese normativa e
distância; para carga conteinerizada a hipótese correspondente é indicada. A
calculadora do PROA preserva as confirmações adicionais e a seleção automática
da tabela para manter a validação do backend e o registro reproduzível.

Ao escolher uma data fora da cobertura confirmada, a tela agora identifica a
última data normativa coberta e bloqueia a continuação para os parâmetros. Uma
falha transitória ao carregar coeficientes recebe mensagem e botão de nova
tentativa no padrão visual do PROA, sem exibir erro cru do navegador.

O teste de interface usa APIs simuladas e valida a exibição dos campos, a
condição de retorno vazio e o payload enviado ao endpoint. Isso não é uma nova
conferência numérica independente com a calculadora pública nem um cálculo
persistido em PostgreSQL hospedado.

## Cálculo regulatório e dados

Versão persistida: Portaria SUROC nº 22/2026, coeficientes oficiais A/B/C/D,
272 combinações publicadas; vigência desde 30/09/2026 e cobertura confirmada
somente até 19/10/2026. A regra aplicável usa Decimal. O componente de ida é
CCD × distância + CC, arredondado a centavos com ROUND_HALF_UP. Nos casos de
retorno vazio reconhecidos, o retorno é discriminado e entra no piso mínimo;
pedágio permanece apartado e o campo `total_with_additions` soma o pedágio
explicitamente informado. Não existem versões históricas anteriores no banco;
datas anteriores a 30/09/2026 e posteriores a 19/10/2026 continuam bloqueadas.
A classificação do usuário é explícita. Veículo completo/tração e confirmação
dos requisitos de alto desempenho definem a tabela. O PROA não confirma elegibilidade
legal de uma operação nem é certificado pela Agência.

A série CONAB descreve pesquisas mensais de preços. Competência não equivale a
data de transporte ou publicação disponível em tempo real. Produto, embalagem,
volume, veículo, eixos e timestamp de publicação não são preenchidos por suposição.
Backtest não sustenta uma cotação para nova operação nem comparação unitária com
piso ANTT por viagem. Não foi feita conversão entre R$/t e R$/viagem porque não
há parâmetros reais que sustentem essa conversão para a base pesquisada.

## Testes e evidências desta execução

- `.venv/bin/pytest -q tests/test_intelligence.py tests/test_integrations.py tests/test_antt_versions.py tests/test_municipalities.py` em `backend/`: **45 passed**, 2 warnings de depreciação do TestClient/AnyIO.
- `ruff check` e `ruff format --check` sobre os módulos/arquivos alterados: **aprovados**.
- `npm run lint`: **aprovado**, sem warnings.
- `npm run typecheck`: **aprovado**.
- `npm run build`: **aprovado**; o bundler mantém aviso de chunk JavaScript principal acima de 500 kB.
- `npm run test:e2e -- tests/intelligence.spec.ts --reporter=line`: **1 passed** nesta rodada. Exercita busca de município mockada, rota→origem/destino, análise histórica, exportação CSV, bloqueio de 22/10/2026 além da cobertura confirmada, retorno à data válida, respostas Sim/Não, hipótese de retorno vazio, payload de cálculo mockado, memória de cálculo e dimensões 1600/1366/1024/768.
- Capturas: `docs/validation/intelligence-central/intelligence-{predictions,antt}-{1600,1366,1024,768}.png`. Valores nas capturas vêm de respostas controladas do Playwright, não são dados operacionais.
- Consulta real de leitura ao endpoint público IBGE para “São Paulo/SP” retornou código 3550308. Testes de CI não dependem de internet.
- Nenhuma migration foi criada: os novos campos são de request/response e a busca IBGE é uma leitura externa sem persistência.

**Limite de integração real:** o teste de navegador desta rodada usa stubs de API e
os testes ANTT usam o banco SQLite de teste. O `DATABASE_URL` local foi classificado
como instância Supabase hospedada; não há configuração separada de homologação
registrada. Por segurança, não enviei cálculo que persiste histórico nem alterei
qualquer dado nessa instância. Portanto, este relatório não reivindica E2E real
FastAPI + PostgreSQL/Supabase nesta rodada.

## Resultado do aceite

**APROVADO para a experiência funcional e acadêmica desta Central nos limites
acima.** A calculadora é preenchível e reproduzível com a única versão normativa
coberta, e a análise histórica usa os dados CONAB revisados. **Não aprovado como
previsão operacional futura** e **não homologado pela ANTT**. Para uma homologação
integrada de escrita, é necessário ambiente Supabase/PostgreSQL de homologação
isolado, com contas SHIPPER autorizadas. Para previsões operacionais, são necessários
dados com cobertura e atributos representativos de fretes efetivamente realizados,
mais avaliação temporal point-in-time e validação independente.

## Nota de vigência e conferência externa — 20/10/2026

A notícia oficial da ANTT consultada nesta rodada ainda identifica a Portaria
SUROC 22/2026 e a vigência iniciada em 30/09/2026. Isso não é prova de que uma
busca exaustiva no DOU/ANTTlegis não encontre ato posterior; a cobertura validada
no banco continua encerrada em 19/10/2026. Assim, o PROA corretamente bloqueia
20/10/2026 até revisão documental dos atos posteriores.

Os testes de regressão `test_antt_versions.py` exercitaram vetores previamente
registrados como conferidos independentemente e a aplicação dos coeficientes
publicados. Nesta execução não foi aberta uma nova sessão na calculadora web da
ANTT; não se declara uma nova conferência online. A notícia oficial consultada
está em [ANTT — Portaria SUROC nº 22/2026](https://www.gov.br/antt/pt-br/assuntos/noticias-defeso-eleitoral/antt-atualiza-coeficientes-do-piso-minimo-do-frete-e-divulga-novo-preco-de-referencia-do-diesel).
