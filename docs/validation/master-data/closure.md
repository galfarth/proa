# Fechamento da Fase 2C — 29/09/2026

**FASE 2C: APROVADA.** Sem bloqueadores no escopo solicitado. Testes,
revisão visual e fluxo operacional com contas reais concluídos.

## Aceite real — SHIPPER → CARRIER → SHIPPER

Ambiente: Supabase Auth, FastAPI local e PostgreSQL/Supabase reais. Roteiro
assistido no Chrome, sem mocks/interceptação das requisições. O operador digitou
as senhas somente no navegador; nenhuma senha/sessão foi exportada. Não foram
criadas contas nem promovidos perfis.

- SHIPPER: login/dashboard, criação/busca/edição/inativação/reativação de produto,
  quick-create de origem, destino, embalagem e rota, preservação do formulário,
  empresa/filial ativa, unidade TON e veículo CARRETA por IDs reais; rascunho,
  reabertura com nomes amigáveis, publicação do Bid e consulta do detalhe.
- Demandas: busca retorna o registro criado; filtro DRAFT o exclui após
  publicação; Limpar + Aplicar restaura a consulta sem os filtros.
- CARRIER: login/dashboard, menu/topbar próprios, oportunidade publicada pelo
  SHIPPER, filtro mínimo de 97 exclui oportunidade de 96 t e limpeza restaura;
  proposta enviada com veículo estruturado e persistida após recarga.
- Minhas propostas: busca retorna a proposta real, valor mínimo de 51.841 exclui
  a proposta de R$ 51.840 e limpeza restaura os resultados.
- Permissões reais: rotas SHIPPER/ADMIN redirecionam CARRIER. API retorna 403
  para criar Demanda, consultar catálogo privado SHIPPER, listar todas as
  propostas do Bid e consultar propostas com empresa alheia. Isolamento entre
  duas transportadoras distintas também está coberto pelos testes de backend;
  o roteiro real usou uma conta CARRIER, não duas.
- Retorno SHIPPER: detalhe da Demanda → propostas recebidas; GET confirma o
  mesmo ID enviado pelo CARRIER, com transportadora, Carreta, R$ 51.840,00 e
  capacidade 96,25 t. Recarga mantém os dados, sem erros de console nessa etapa.
- Logout concluído após cada sessão, incluindo o retorno final SHIPPER.
- Consulta independente no PostgreSQL confirma vínculos Demanda/Bid/Proposta,
  veículo por ID, volume `96.000` e capacidade `96.250` intactos. Interface
  apresenta `96 t` e `96,25 t`; nenhuma alteração de escala no banco.

Evidência: [resultado real](live/result.json) e capturas em `live/`, inspecionadas
visualmente. Registros de validação mantidos e identificados por
`F2C-1790728268466`: cinco cadastros privados (produto, dois locais, embalagem,
rota), Demanda `DEM-2026-8F3696`, Bid `BID-2026-E04010` e proposta
`PROP-2026-8A857B`. O roteiro assistido corrigiu seleções prematuras do próprio
script antes de persistir a demanda; não foi necessária correção adicional do
produto no fluxo real. Não houve seleção de proposta nem contrato.

ADMIN foi validado por testes de API/permissão, UI com respostas simuladas e
comparação visual; não foi usada uma conta ADMIN real. Isso é distinto dos
roteiros reais SHIPPER/CARRIER exigidos e concluídos acima.

## Revisão do repositório

O estado inicial continha 17 arquivos rastreados de frontend modificados e
44 arquivos não rastreados (testes, SVGs, documentação e evidências). O diff
foi revisado, incluindo conteúdo dos novos testes/formulários/estilos e
metadados dos seis SVGs ADMIN, todos locais, não vazios e de 24 × 24 px.
O inventário está em [changed-files.txt](changed-files.txt).

- Escopo: manutenção ADMIN, filtros, exibição de quantidades, testes e docs.
- `.env` de frontend/backend estão ignorados. Nenhum `.env`, credencial real,
  arquivo temporário, HAR, trace ou storage state está entre os candidatos.
- Inspeção e varredura de padrões de chaves privadas, tokens e URLs de banco
  com senha não encontraram segredos nas alterações textuais. A ocorrência
  em README.md:190 é o exemplo literal USER:PASSWORD@HOST, já existente,
  e não uma credencial.
- Capturas novas documentam ADMIN, filtros e volumes nas larguras descritas.
  As capturas de dashboards foram atualizadas pela correção de quantidades.
  Regenerações incidentais das capturas antigas de catálogos/cotação foram
  retiradas do diff; nenhum trabalho pré-existente foi descartado.
- Não houve mudança de modelo, migration, regra de seleção ou contratação.

## Verificações técnicas

| Verificação | Resultado |
| --- | --- |
| `npm run build` (TypeScript + Vite) | Aprovado após correção dos dashboards |
| `npm run lint` | Aprovado |
| Playwright, execução final isolada | 47 aprovados em 1,3 minuto; código de saída 0 |
| `.venv/bin/pytest -q` | 51 aprovados; 1 remoto ignorado por padrão |
| `.venv/bin/ruff check .` | Aprovado |
| `.venv/bin/ruff format --check .` | 49 arquivos aprovados |
| `PROA_TEST_REMOTE=1 ... pytest tests/test_remote_quotation.py -q --tb=no` | 1 aprovado no PostgreSQL real, com rollback |
| `alembic heads` — código local | `20260924_0004`, head único |
| `alembic current` — Supabase configurado | `20260924_0004 (head)` |
| FastAPI em execução / health | HTTP 200 |
| Nova migration | Não necessária; nenhuma criada/aplicada |

O backend emite dois avisos de depreciação das dependências de TestClient;
não houve falha de teste. O health confirma o processo HTTP; o teste remoto e
Alembic confirmam separadamente a conexão com PostgreSQL.

Histórico desta rodada: suíte inicial de 45 testes aprovada; acrescentadas
verificações de consulta dos filtros e dois testes de busca/paginação ADMIN.
A primeira rodada ampliada errou o localizador do select Status; corrigido
para consulta por role/nome acessível, com os três testes aprovados em seguida.
Uma execução de 47 testes passou nas asserções, mas travou no encerramento e
saiu por timeout. A repetição final isolada passou os 47 e encerrou com código 0.
A geração de capturas também teve uma tentativa na pasta raiz (configuração
incorreta), corrigida executando o comando em frontend/. Nenhuma dessas
execuções incompletas foi usada como aprovação.

Todos os testes Playwright existentes usam Auth/API simuladas, inclusive o
arquivo chamado `auth-real.spec.ts`. Eles verificam o comportamento da integração,
mas seu nome não comprova uso de contas reais.

## Comportamentos revisados

- ADMIN: CRUD sem exclusão física, ativação/inativação, busca local e superior,
  paginação, erros recuperáveis, F5/logout e restrição de rotas. Unidades
  preservam código, símbolo, dimensão e precisão na edição; nome/situação
  podem mudar. Globais não dependem de empresa/filial nem enviam company_id.
- Selects operacionais: consulta global, IDs/hidratação e inativos controlados;
  produtos/embalagens/locais/rotas privados respeitam o contexto. Backend
  verifica IDs, veículo estruturado, referências cruzadas e rota compatível.
  A cotação segue limitada a TON/KG/UNIT; cadastrar unidade não cria conversão.
- Filtros: três drawers em 1440, 768 e 390 px, último campo acessível e ações
  fixas; aplicação envia status e mantém empresa/filial, reabertura mantém o
  status e Limpar + Aplicar remove-o da consulta. Testes de API confirmam que
  filtros alteram resultados, incluindo volume, valor e referências por ID.
- Quantidades: `96.000` → `96`; `96.250` → `96,25`; `1234.567` → `1.234,567`.
  A revisão encontrou exibição literal também nos dashboards; corrigida em
  QuotationPanel com o mesmo helper. Tests de ambos os perfis verificam `96 t`.
  Capacidade decimal enviada no POST permanece intacta. Numeric(14,3) e regras
  de persistência não foram alterados.
- Perfis: testes cobrem proibição de CARRIER criar Demanda, isolamento de
  catálogos privados e propostas concorrentes, além de identidade/menu/topbar.

## Revisão visual

Consultados novamente via Figma MCP, com contexto, screenshot e referências
às imagens, os frames LIVE: `145:5541`, `145:6783`, `145:5599`, `145:5677`,
`145:5705`, `145:5735`, `145:6863`, `145:6995`, `145:7025` e `145:8129`.
Overlays suplementares: `212:10832`, `276:10812`, `276:10860`.
Skill aplicada: figma-design-to-code.

Inspeção individual de capturas renderizadas:

| Tela | Evidência inspecionada |
| --- | --- |
| Dashboards SHIPPER/CARRIER | `dashboard/*/implementation-1440.png`; 768 px após correção |
| Demandas e Bids | `quotation/shipper/list-1440.png` |
| Nova Demanda — Operação/Comercial/Publicar | `quotation/shipper/{operation,commercial,publish}-1440.png` |
| Oportunidades / Minhas propostas / Enviar proposta | `quotation/carrier/{opportunities,proposals,proposal}-1440.png` |
| Cadastros | `catalogs/{locations,products,packagings,routes,units,vehicle-types}-1440.png`; locais em 390 px |
| Unidades ADMIN | `admin/units-1440.png`, formulário em 1440/390 px |
| Tipos de veículo ADMIN | `admin/vehicle-types-1440.png`, lista/formulário em 390 px |
| Drawers | `visual-review/demands-filters-390.png`, `opportunities-filters-1440.png`, `proposals-filters-768.png` |

Estrutura, Inter, sidebar, paleta, cards, inputs, bordas, espaçamento e ações
preservam o design PROA. CRUDs sem frame próprio reutilizam o design system;
ADMIN segue Configuração operacional LIVE. Não houve redesenho.

Adaptações já documentadas permanecem: contexto autorizado em vez de empresa
fictícia; menu SHIPPER agrupado; campos adicionais por ID; status implementados
em vez de seleção/contratação fictícias; ausência de Nova demanda e de dados
SHIPPER no contexto CARRIER. Sem previsões ou pisos regulatórios inventados.
Indicadores dos módulos futuros nos dashboards continuam demonstrativos e
identificados como tal, fora da implementação desta fase.

As tabelas estreitas usam rolagem horizontal. Capturas fullPage antigas em
768/1024 repetem partes fixas; dashboards novos usam viewport em todas as larguras,
sem atribuir esse artefato de captura ao comportamento do produto. A revisão
é das telas e estados descritos; não é auditoria exaustiva de todos os estados
ou equivalência pixel a pixel. Aceite visual do escopo revisado concluído;
aceite com dados/contas reais concluído conforme evidências acima.

## Git e próxima fase

O fluxo real e os critérios de aceite foram concluídos. O fechamento reúne
somente as alterações revisadas de Master Data, ADMIN, filtros, volumes,
testes e documentação em um commit coerente. Antes do commit, conferir
`git diff --cached --name-only`, inspecionar segredos no conteúdo staged e
executar `git diff --cached --check`. Confirmar `git status` limpo após o commit.

A proposta de comparação e seleção, com telas, banco, endpoints, autorização,
estados, critérios e vínculo com contrato futuro, está no
[plano](../../IMPLEMENTATION_PLAN.md#proposta-da-próxima-fase--comparação-e-seleção-não-implementada).
Nenhuma funcionalidade dessa próxima fase foi implementada.

## Reprodução

```sh
# backend/
.venv/bin/pytest -q
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/alembic current
.venv/bin/alembic heads
PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_remote_quotation.py -q --tb=no

# frontend/
npm run build
npm run lint
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --workers=1 \
  --global-timeout=180000 --output=/tmp/proa-phase2c-final-isolated
```

Para o fluxo real, seguir o [roteiro assistido](../demands-bids/README.md) e
complementar os checks de aceite deste relatório; o script existente
não cobre sozinho toda a manutenção de cadastros, rota/veículo e restrições
manuais exigidas no aceite. Senhas são digitadas apenas no navegador.
