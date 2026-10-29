# Entrega da estimativa mensal de fretes — 29/10/2026

Funcionalidade implementada e validada localmente: estimativa da próxima competência da pesquisa mensal CONAB, em R$/t, para 11 rotas conhecidas. É o caminho B solicitado. **RF34–35, previsão integral por operação, continua sem validação operacional.** Pesquisa de preços não representa viagens realizadas nem cotação comercial assegurada.

## Implementação entregue

- Aquisição reproduzível de PDFs e metadados oficiais, preservando os originais e seus SHA-256; importação conservadora e municípios identificados pelo IBGE.
- Limpeza, deduplicação por rota/competência, pares mensais consecutivos, separação temporal e comparação de baseline, RLM, SVR e MLP. Seleção somente pela validação.
- Artefato local versionado, modelo da avaliação congelada, previsões de teste, cartão do modelo e base factual derivada persistidos em `backend/app/ml/bundled/`. A demonstração não baixa dados ao abrir.
- Carregamento com conferência de hashes, versão do scikit-learn e código do pipeline; nenhum upload de pickle é aceito.
- `GET /api/v1/intelligence/market-estimates/catalog` e `POST /api/v1/intelligence/market-estimates`, autenticados e restritos a Embarcador. O contrato recebe somente `route_id` e `target_month`; atributos operacionais extras são recusados.
- Tela integrada à navegação existente, origem/destino limitados à cobertura, resultado com unidade, referência, fonte, versão, desempenho e limitações. Trocar parâmetros limpa o resultado e cancela a requisição. ANTT permanece separado.
- Banco hospedado, documentos fiscais, pagamentos, Word e formulário de avaliação não foram modificados nesta rodada.

## Fontes utilizadas e procedência

Acesso em 29/10/2026. O manifesto completo, com URL e hash de **cada arquivo original**, publicação/revisão e transformações, está em [provenance.json](../../backend/app/ml/bundled/monthly-survey/a2278da0d79aa0cd5f0f54eb9b6657e63589cb8d7367fb338b3c19ff5a0bc2cb/provenance.json). Os PDFs brutos permanecem localmente em `backend/app/ml/data/raw/conab-public-20261029/`, ignorados pelo Git.

| Fonte | Conteúdo efetivamente aproveitado | Condições e limites |
|---|---|---|
| [CONAB — Boletim Logístico](https://www.gov.br/conab/pt-br/atuacao/logistica/boletim-logistico) | 27 PDFs de 2024–2026; tabelas históricas com origem/UF, destino/UF, KM, competência e preço nominal em R$/t | Pesquisa mensal agregada; não viagens ou CT-es. Rodapé do portal: CC BY-ND 3.0. PDFs preservados sem alteração e não republicados no Git; somente fatos extraídos com atribuição. A própria pesquisa DF ressalva que não define preço referencial de mercado. |
| [IBGE — Localidades/municípios](https://servicodados.ibge.gov.br/api/v1/localidades/municipios) | Código municipal e UF para correspondência exata de nome/UF após normalizar acentos | API pública oficial; licença específica do endpoint não identificada na resposta. Não foi calculada distância a partir de coordenadas. SHA-256 do JSON: `86ecdccdf97d72e7e5e46f0854cfcea8bacc28154cc1bc4ed0e6110e3a6c9c02`. |

Exemplo rastreável: [boletim de outubro/2026](https://www.gov.br/conab/pt-br/atuacao/logistica/boletim-logistico/boletim-logistico-outubro-2026.pdf/@@download/file), página 35: Araçatuba/SP → Santos/SP, setembro/2026, R$200/t e 604 km informados pela fonte. A persistência estima R$200/t para outubro/2026. Documento/revisão publicado em 27/10/2026: isso **não** representa previsão com 30 dias de antecedência.

Fontes candidatas efetivamente verificadas, sem mistura indevida:

| Fonte investigada | Decisão |
|---|---|
| [ANTT — CIOT aberto](https://dados.antt.gov.br/pt_PT/dataset/ciot) e dicionário | Contagens agregadas, municípios e NCM; não fornece alvo de preço de frete nessa base. Não usado no treinamento. Piso ANTT é referência regulatória distinta. |
| [ESALQ-LOG/SIFRECA — FAQ](https://esalqlog.esalq.usp.br/faqsifreca) | Indicadores públicos parciais; série histórica completa depende de assinatura/orçamento. Sem acesso a conta, compra ou reprodução de série restrita. |
| [ANP — histórico de combustíveis](https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/serie-historica-de-precos-de-combustiveis) | Diesel é variável auxiliar possível, não alvo de frete. Nenhum enriquecimento sem correspondência temporal/geográfica foi feito; não integra o modelo entregue. |
| [LabTrans/UFSC](https://www.labtrans.ufsc.br/fretes/) | Página descritiva e exemplos; não foi confirmada base bruta reutilizável para esta implementação. |
| [Repositório UFPR](https://acervodigital.ufpr.br/xmlui/handle/1884/101481) | Candidato acadêmico localizado; acesso retornou HTTP 500, sem obtenção de base bruta utilizável. |
| Portal de Informações CONAB | Endpoint de fretes apresentou falha TLS/502; a aquisição utilizou o índice oficial de PDFs. |
| Exportações locais ignoradas pelo Git | Backup anterior contém 12 CT-es, 17 demandas, 12 propostas e 7 contratos; insuficiente, parcialmente demonstrativo e sem procedência adequada para treinar previsão operacional. Não foi publicado. |

## Base aproveitada e exclusões

- 4.815 células de preço extraídas de tabelas aceitas; 1.780 duplicidades removidas, incluindo 115 preços conflitantes em republicações. Retida a primeira publicação recuperada para a mesma rota/competência, com rastreabilidade dos conflitos.
- **3.035 observações únicas, 162 rotas e 41 competências**, de abril/2023 a setembro/2026. Março/2025 ausente. Os meses antigos aparecem em colunas comparativas dos boletins posteriores.
- SHA-256 do CSV: `a2278da0d79aa0cd5f0f54eb9b6657e63589cb8d7367fb338b3c19ff5a0bc2cb`.
- Exclusões do importador: 793 ocorrências de município não resolvido/ambíguo; 68 tabelas com grade ambígua; 656 preços ausentes/inválidos; 27 tabelas sem cabeçalho explícito; 57 distâncias ausentes/inválidas. As categorias têm unidades diferentes (tabelas/células), portanto não devem ser somadas como registros.
- Somente R$/t; R$/saca não convertido. Sem imputar SI/zero, produto, embalagem, volume, veículo, eixos ou distância. KM é a distância declarada pela fonte, sem certificação independente de método rodoviário.
- 571 pares supervisionados de meses consecutivos: 551 observações excluídas por primeiro mês/lacuna e 1.913 por disponibilidade documental. Outras seis amostras foram purgadas nas fronteiras temporais.

## Avaliação temporal

Regra: mês anterior da mesma rota como informação conhecida; publicação/revisão deve preceder a publicação do alvo e o fim da competência alvo. Rótulos de treino/validação publicados depois da primeira emissão da partição seguinte são purgados. Preprocessamento categórico e numérico ajustado somente no treino. Não há duplicação de rota/competência entre partições.

| Partição | Registros totais | Rotas totais | Competências | Registros avaliados em rotas conhecidas | Rotas avaliadas |
|---|---:|---:|---|---:|---:|
| Treino | 420 | 111 | 7: jun/2025–mar/2026, com lacunas | 420 | 111 |
| Validação | 61 | 35 | 2: mai–jun/2026 | 53 | 28 |
| Teste | 84 | 47 | 3: jul–set/2026 | 67 | 36 |

As oito amostras de rotas novas na validação e 17 no teste não entram nas métricas de rotas conhecidas. Rotas novas são recusadas na consulta; **não foi demonstrada generalização para rotas inéditas**. A lista exata das competências está no cartão versionado.

| Método | MAE validação (R$/t) | MAE teste (R$/t) | RMSE teste (R$/t) | MAPE teste | R² teste |
|---|---:|---:|---:|---:|---:|
| **Baseline — persistência** | **8,07** | **9,10** | **12,66** | **3,88%** | **0,9851** |
| RLM | 22,10 | 20,14 | 23,27 | 8,76% | 0,9498 |
| SVR | 25,41 | 34,31 | 42,33 | 18,36% | 0,8339 |
| MLP | 15,97 | 30,97 | 37,91 | 11,62% | 0,8668 |

O baseline venceu pela validação; nenhum modelo complexo superou esse comparador. O método ativo utiliza **somente o preço do mês anterior**. Os outros modelos receberam identificadores de rota, preço e KM defasados, sazonalidade e ano. O artefato de consulta foi reajustado nos pares disponíveis após congelar a avaliação; as métricas publicadas continuam sendo do ajuste somente no treino.

Erro absoluto mediano do baseline no teste: R$8,33/t; percentil 90: R$20/t; maior erro: R$44,37/t em Catanduva → Santos, jul/2026. Esses números descrevem erros observados, **não intervalos de confiança**. R² global alto pode refletir diferenças de nível entre rotas e persistência mensal, não precisão operacional por viagem. A amostra de teste é pequena e regional. Erros por rota e casos piores estão no cartão/CSV de previsões.

Limitação de disponibilidade: datas das páginas ajudam a excluir informação tardia, mas não comprovam os bytes históricos dos PDFs na publicação original. A avaliação é retrospectiva, sem certificação point-in-time. O boletim geralmente é publicado durante o mês seguinte: a estimativa do mês alvo pode ocorrer já durante esse mês.

Cobertura atual: Araçatuba, Campinas, Catanduva e Franca/SP → Santos/SP; Brasília/DF → Araguari/MG, Uberaba/MG, Guarujá/SP, Osvaldo Cruz/SP, Santos/SP, Paranaguá/PR e Imbituba/SC. Regra de cobertura fixada por contagens e atualidade, sem excluir rotas pelo erro no teste: rota conhecida no treino, pelo menos seis pares mensais, três observações de teste e referência setembro/2026 presente.

## Executar no macOS/zsh

No checkout existente, mantenha os `.env` locais. Para outra instalação, use os exemplos e configure Auth/banco conforme `docs/AUTH.md`; nunca coloque chave administrativa em variável `VITE_`. Não é necessário seed, migração ou download de fontes para demonstrar o módulo com o bundle entregue.

Terminal 1:

```sh
cd "/Users/gabriel/Documents/pro - tcc/backend"
python3.12 -m venv .venv  # somente se ainda não existir
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2:

```sh
cd "/Users/gabriel/Documents/pro - tcc/frontend"
npm ci
npm run dev -- --host 127.0.0.1
```

Entre com um usuário Embarcador autorizado em `http://127.0.0.1:5173` e abra **Inteligência → Análise preditiva**. Selecione Araçatuba/SP e Santos/SP; o resultado de outubro/2026 é R$200/t, com referência setembro/2026. Verifique a fonte e a comparação; trocar origem limpa o resultado. O login normal depende da configuração Auth existente. O endpoint não tem modo público de autenticação desativada.

Reproduzir aquisição e importação (backend; acesso à internet somente nesta etapa):

```sh
.venv/bin/python -m app.ml.market.acquire
.venv/bin/python -m app.ml.market.importer
```

Os arquivos brutos já existentes são preservados; arquivos novos recebem manifesto/hash. Páginas públicas podem mudar, portanto a reprodução exata do resultado usa o CSV versionado abaixo.

Repetir treinamento offline sem substituir o artefato entregue:

```sh
proa_artifacts=$(mktemp -d "${TMPDIR:-/tmp}/proa-market.XXXXXX")
.venv/bin/python -m app.ml.market.training \
  --processed app/ml/bundled/monthly-survey/a2278da0d79aa0cd5f0f54eb9b6657e63589cb8d7367fb338b3c19ff5a0bc2cb \
  --artifacts "$proa_artifacts"
```

O identificador combina protocolo, hash dos dados e do código. Diretórios de versão são imutáveis; para nova execução use outra pasta de artefatos. O treino mensal não cria `artifacts/current.json` do modelo operacional antigo.

## Verificações desta entrega

- Backend completo: **517 passaram, dois pulados** (opt-in de banco remoto); dois avisos de depreciação de dependências. Ruff passou.
- Frontend completo: 111 passaram e uma falha ambiental inicial (502/ECONNREFUSED, API 8000 desligada). Após iniciar a API, os dois testes de integração local e o teste mensal foram repetidos: **três passaram**, incluindo o teste antes falho. Não foi apresentado 502 como teste aprovado.
- Integração mensal: interface real e inferência Python com artefato CONAB real; identidade de teste isolada e demais módulos interceptados. Testa resultado, cancelamento/limpeza, ausência de erros JavaScript e overflow em 1440/390 px. Isso não equivale a um novo login real no Supabase com dados operacionais.
- Testes de API: autenticação JWT e restrições SHIPPER/CARRIER/ADMIN em banco SQLite isolado. Incluem entrada fora de cobertura, rejeição de atributos inventados e integridade do artefato.
- Regressão do PDF original: Brasília → Araguari, nov/2025, R$123,33/t e 392 km na página 4; tabela GO ambígua da página 5 recusada. A checagem inicial de outra tabela foi corrigida para respeitar a exclusão conservadora, sem afrouxar o parser.
- Após ampliar o pacote offline: **11 testes do módulo passaram**, incluindo hash do CSV e previsões congeladas.
- Cópia exportada somente do Git, sem `.env`, dados brutos, artefatos ignorados ou arquivos não rastreados: carregou as 11 rotas, calculou R$200/t, leu as 846 observações históricas revisadas e repetiu o treinamento offline com o mesmo MAE de teste.
- Dois testes numéricos dos gráficos passaram. ESLint, TypeScript e build passaram. Aviso existente de chunk JS acima de 500 kB permanece.
- Capturas reais, limitadas ao viewport: [desktop](../validation/market-20261029/market-real-1440.png) e [mobile](../validation/market-20261029/market-real-390.png). A navegação permanece fixa e o conteúdo rola; não foi montado um print de página inteira com menu centralizado.
- Docker não está instalado neste ambiente. O Dockerfile foi preparado, mas a imagem não foi construída nem homologada.

Comandos: `.venv/bin/ruff check app tests` e `.venv/bin/pytest -q` no backend; `npm run lint`, `npm run typecheck`, `npm run build` e `npm run test:e2e` no frontend. A suíte completa de frontend inclui integração local e requer API 8000 iniciada. O teste mensal inicia seu próprio servidor de teste em loopback, nunca uma API pública sem autenticação.

## Pendências concretas e ordem de fechamento

| Prioridade | Pendência | Condição objetiva de conclusão |
|---|---|---|
| P0 | Hospedagem e URL externa | Reconectar o app Netlify (conector retornou UNAUTHORIZED) e informar/disponibilizar serviço para API Python. Netlify hospeda o frontend; Functions nativas não executam este FastAPI Python. Sem URL pública validada até aqui. |
| P0 | Configuração do ambiente publicado | Definir `VITE_API_BASE_URL=https://API/api/v1`, `VITE_SUPABASE_URL` e chave publicável no build; configurar variáveis privadas somente no backend, `CORS_ORIGINS` com a origem Netlify e URLs de retorno do Auth/convites; então testar login e consulta real pela URL externa. Não enviar senhas/tokens na conversa. |
| P1 | RF34–35 operacional | Obter histórico real suficiente e comparável de viagens/cotações com atributos efetivos, datas de disponibilidade e autorização; validar o domínio operacional. O caminho B entregue não encerra esse requisito original. |
| P1 | AUD-2026-000003 | Faltam XMLs/documentos originais correspondentes aos três CT-es da auditoria, com chaves correspondentes, municípios fiscais/cMunIni/cMunFim e vínculo à operação/contrato/filial. COAGRIL, Unaí e Bonfinópolis isoladamente não comprovam destino fiscal. Nenhum documento correspondente foi localizado no backup; preservar bloqueio, sem aprovar ou alterar histórico. |
| P1 | Validação pública do conjunto | Reproduzir instalação em banco vazio de teste e fluxo autenticado na hospedagem. Nesta rodada não houve nova homologação remota do restante dos módulos. |
| P2 | Avaliação com usuários | Coleta/análise reais em etapa separada, conforme solicitado. Forms e Word fora desta entrega. |
| P2 | Robustez estatística e atualização | Ampliar meses e rotas de fontes compatíveis, conferir mais tabelas originais e reavaliar a cada atualização. Sem promessa de rotas novas, antecedência fixa ou intervalo calibrado. |

Configuração pronta em `netlify.toml`, guarda de variáveis públicas e `backend/Dockerfile`. Preparação de hospedagem não equivale a deploy. O relatório de 28/10 permanece histórico; esta entrega acrescenta a estimativa mensal, sem revogar os bloqueios de aceite integral.

A guarda de build foi exercitada com configuração pública fictícia: aceita HTTPS público e recusa localhost, chave privada e variável obrigatória ausente (quatro verificações aprovadas).

Commits técnicos: `dc38e1d` preserva gráficos/ajustes locais existentes; `9a935b0` implementa pipeline/API/bundle público; `5a03b39` integra interface/teste/capturas. Arquivos desconhecidos, capturas anteriores, backup privado e materiais do Forms foram preservados fora destes commits.
