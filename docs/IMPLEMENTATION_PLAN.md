# PROA — Plano de implementação

## Status e decisões de base

Fase 0 implementada no escopo de preparação local: frontend mínimo, API,
configuração por ambiente e infraestrutura de banco/migrações. Fases 1A e 1B
implementadas para o Login e o fluxo visual/local de autenticação.
Fase 1C implementada: Supabase Auth, sessão, validação JWT/JWKS e perfis no
FastAPI. PostgreSQL remoto conectado e migration `20260921_0001` aplicada.
Dois usuários Auth foram criados manualmente e associados a SHIPPER/CARRIER.
O responsável confirmou a validação da autenticação real.
Storage e os demais módulos continuam planejados.

Atualização de estado anterior à Fase 2C: as revisions `20260924_0002` e
`20260924_0003` estão aplicadas no PostgreSQL remoto. Empresas, filiais,
memberships, Demandas, Bids, convites e propostas já existem. O fluxo atual
inclui criação/edição de rascunho, publicação, oportunidades e envio/listagem
de propostas; comparação/seleção e contratação ainda não estão concluídas.

- Supabase: PostgreSQL, Auth e Storage como infraestrutura principal.
- FastAPI: backend responsável por operações de domínio com regras de negócio,
  autorização, auditoria ou consistência; o frontend não deve contorná-lo.
- `Demand 1:N Bid`: cada Bid pertence obrigatoriamente a uma única Demanda.
- `Invoice 1:N CT-e`: um CT-e pode não ter fatura ou ter apenas uma fatura ativa.
  Manter `invoice_ctes` com `UNIQUE (cte_id)` e trilha de auditoria separada
  para o histórico de associações.

## Fase 0 — Fundação técnica

Objetivo: preparar uma base executável e reproduzível para desenvolver os
fluxos do PROA incrementalmente.

Entregas planejadas:

1. Definir versões de runtime, gerenciador de pacotes e dependências; registrar
   instalação e execução no README e manter arquivos de lock aplicáveis.
2. Inicializar React + TypeScript + Vite e React Router em `frontend/`, com
   organização por funcionalidades, componentes reutilizáveis, assets,
   layouts, rotas e cliente HTTP centralizado.
3. Inicializar FastAPI + Pydantic em `backend/`, com separação de API, serviços,
   repositórios, schemas, modelos, configuração, banco e futuro módulo `ml/`.
4. Preparar configuração por ambiente, `.env.example` sem segredos e CORS
   para o desenvolvimento local.
5. Preparar integração PostgreSQL/Supabase, adotar SQLAlchemy e Alembic para ORM
   e migrações e documentar a configuração de Auth e Storage. As entidades e
   políticas de domínio serão implementadas nas respectivas fases.
6. Disponibilizar endpoint de saúde e configurar lint, tipagem, build e base
   de testes para o frontend e backend.

Critérios de conclusão:

- Instalação e inicialização reproduzíveis pelos comandos do README.
- Frontend inicia e passa em build, tipagem e lint.
- API inicia e o endpoint de saúde responde corretamente.
- Configuração de banco e mecanismo de migração verificados no ambiente de
  desenvolvimento, com dependências externas e pendências documentadas.
- Variáveis necessárias estão documentadas e segredos ficam fora do Git.

A Fase 0 prepara a estrutura; login, módulos de negócio e treinamento preditivo
pertencem às fases seguintes.

## Fase 1 — Autenticação e contexto de acesso

### Recorte entregue — Fase 1A: Login

- Frame `145:5302` consultado pelo MCP: design context, screenshot, metadados e assets.
- `/login` como rota principal; `/` redireciona para ela.
- Layout de autenticação, formulário e controles reutilizáveis, com CSS próprio.
- Assets originais armazenados localmente e fonte Inter servida pelo frontend.
- E-mail/senha, mostrar/ocultar, checkbox local, hover, foco e validação nativa.
- Na entrega 1A, as ações exibiam somente feedback local; na 1B, recuperação e
  acesso passaram a navegar para as etapas locais descritas abaixo.
- Comparação visual com correções, responsividade e verificações técnicas
  registradas em [Validação do Login](validation/login/README.md).

### Recorte entregue — Fase 1B: fluxo visual/local

- Consultados individualmente via MCP os frames LIVE `145:5347`, `145:5375`,
  `145:5413`, `145:5441`, `145:5465`, `145:5493` e `145:5517`.
- Rotas `/forgot-password`, `/verify-code`, `/reset-password`, `/password-changed`,
  `/first-access`, `/activation-complete` e `/auth/loading` implementadas.
- Recuperação completa e ativação navegáveis; qualquer código de seis dígitos
  permite avançar na demonstração. Nenhum e-mail é enviado ou senha persistida.
- Validações locais de e-mail, senha/confirmação, convite obrigatório e formato
  do CPF; teclado, colagem e reenvio simulado no campo de código.
- Carregamento reutilizável com transição local de 900 ms de volta ao Login,
  sem sessão, Dashboard ou acesso por perfil naquele recorte. Sessão real e
  acesso SHIPPER/CARRIER foram entregues nas fases posteriores.
- Layout, hero, marca, campos e botões da 1A reutilizados por composição.
- Comparação individual com Figma, correções e evidências; regressão do Login
  idêntica às capturas aprovadas em desktop e mobile neste ambiente.
- Build, lint e TypeScript aprovados; nove testes de navegador e verificações
  nas larguras 1600, 1366, 1024, 768 e 390 px. Evidências e reprodução em
  [Validação da Fase 1B](validation/auth/README.md).
- Backend, domínio, arquitetura e mapa do Figma preservados.

### Recorte entregue — Fase 1C: autenticação real

- Cliente Supabase centralizado, AuthProvider, sessão e logout.
- `/auth/loading` acompanha autenticação e consulta real do perfil, sem timer.
- JWT assinado validado por JWKS, issuer, audience e expiração; perfil pelo `sub`.
- `user_profiles` com perfil validado no servidor; RLS e acesso direto revogado.
- Migration Alembic `20260921_0001` revisada e aplicada, sem usuários inseridos.
- ProtectedRoute e destinos mínimos `/app`, `/carrier` e `/admin`.
- Testes de acesso, sessão, perfis, inatividade e erros; [guia operacional](AUTH.md).
- Nenhum Dashboard ou modelo de frete implementado.

### Entregas restantes da Fase 1

- Conectar os fluxos visuais de recuperação,
  redefinição, primeiro acesso e ativação ao Supabase Auth.
- Modelar usuários, empresas, filiais, vínculos, perfis e permissões.
- Separar navegação, layouts e contexto de Embarcador e Transportadora;
  preparar o contexto administrativo.
- Extrair componentes e tokens visuais necessários às telas implementadas.

Conclusão: autenticação e encerramento de sessão funcionam, rotas e API
rejeitam acessos indevidos e há testes de isolamento por perfil e empresa.
O login deve estar validado visualmente contra o Figma.

## Fase 2A — Application Shell e dashboards

Recorte autorizado: layout autenticado compartilhado e dashboards dos frames
LIVE `145:5541` e `145:6783`, sem implementação de Demandas/Bids.

- AppLayout, Sidebar e Topbar configuráveis por perfil; identidade da API real.
- `/app` e `/carrier` substituem as páginas temporárias; `/admin` preservado.
- Cards, operações, prioridades e insights em fixtures demonstrativas isoladas.
- Correções do contexto Transportadora e ausência de empresa fictícia atribuída.
- Filtros locais, estados sem resultados e avisos para módulos ainda indisponíveis.
- Responsividade em 1600, 1366, 1024 e 768 px e comparação em 1440 × 900.
- Build/lint e regressão de autenticação; [evidências e pendências](validation/dashboard/README.md).
- Nenhuma alteração de backend, tabela ou migration.

## Fase 2C — Master Data e contexto organizacional (concluída e aprovada)

Decisão aprovada em 24/09/2026, documentada antes das novas migrations.

1. Manter companies/branches/company_memberships/user_profiles e a base de
   cotação existente. Transportadoras são companies tipo CARRIER.
2. Criar locations/products/packagings/routes privados por empresa e
   units/vehicle_types globais controlados, com código único, inativação e
   validação de escopo na API e no banco. Não implementar RBAC granular.
3. Introduzir contexto empresa/filial no AppLayout, seleção automática somente
   para opção única, seleção explícita entre múltiplas e limpeza no logout.
4. Criar CRUDs, selects pesquisáveis paginados e quick-create de cadastros
   privados, preservando a identidade PROA e os dados dos formulários.
5. Acrescentar FKs opcionais ao banco de Demandas/Propostas para transição;
   novas gravações usam IDs. Preservar textos e registros antigos, sem deduzir
   vínculos ambíguos. Adaptar filtros por ID e preservar preço por tonelada.
6. Agrupar menu SHIPPER em Operação, Cadastros, Inteligência e Administração;
   acrescentar Nova demanda global para SHIPPER com escopo autorizado.
7. Propor snapshot operacional JSON imutável no Bid, sem event sourcing;
   documentar separadamente sua eventual implementação.
8. Preparar arquitetura de dashboards nativos, sem instalar ECharts ou criar
   módulo analítico completo nesta fase.

Validação: isolamento, referências cruzadas, rota incompatível, CRUD/inativação,
lookup/quick-create, IDs, histórico, Bid/Proposta legados, regra por tonelada,
filtros, regressão Auth/Dashboards; build/lint frontend, pytest/Ruff backend,
revisão e confirmação do head Alembic remoto. Registrar resultados ao concluir.
Contratos, CT-es, Faturas, Auditorias, Pendências e RBAC granular ficam fora.

Revisão de 25/09/2026: cadastros privados, consultas globais, contexto de
empresa/filial, seletores/cadastro rápido e integração por IDs implementados.
Banco remoto confirmado no head `20260924_0004`; teste transacional de
Demanda → Bid → Proposta aprovado com rollback. Build/TypeScript, ESLint,
39 testes locais de backend, 27 testes de navegador (um worker), Ruff e
formatação aprovados. Resultados de
navegador e limitações estão no [relatório de validação](validation/master-data/README.md).
Corrigido o reaproveitamento de rascunho ao trocar de contexto após falha
na publicação, com teste de regressão. A conexão local do banco foi ajustada
para o session pooler após falha na conexão direta.

Atualização de 29/09/2026 — implementação concluída no escopo da Fase 2C:

- [x] Master Data privado: locais, produtos, embalagens e rotas.
- [x] Unidades e tipos de veículo globais, com manutenção por ADMIN na API e UI.
- [x] Contexto autorizado de empresa/filial e limpeza na troca de sessão.
- [x] Selects estruturados por ID, pesquisa/paginação e hidratação.
- [x] Quick-create de cadastros privados integrado à demanda.
- [x] Integração dos cadastros com Demandas e propostas.
- [x] Filtros contextuais com ações disponíveis durante a rolagem.
- [x] Formatação pt-BR dos volumes nos resumos de Bid, proposta e dashboards.

Aceite concluído em 29/09/2026 (America/Sao_Paulo): fluxo real SHIPPER cria
Demanda com cadastros e publica Bid → CARRIER envia proposta → SHIPPER consulta
proposta recebida. Supabase Auth, FastAPI e PostgreSQL reais, sem mocks.
Build/lint, 47 testes frontend, 51 backend e 1 remoto aprovados; Ruff e Alembic
validados; revisão visual concluída. Resultados e limites no
[fechamento da Fase 2C](validation/master-data/closure.md).
O [snapshot de publicação](BID_SNAPSHOT_PROPOSAL.md) permanece somente uma
proposta separada. Comparação/seleção e contratação continuam fora deste recorte.

## Fase 2C.1 — Smart Forms / Autofill

Melhoria operacional anterior à comparação/seleção. Implementada sobre os
campos existentes, sem migration e sem regras regulatórias novas.

- [x] CEP pelo FastAPI: BrasilAPI, fallback ViaCEP, timeout/cache/rate limits.
- [x] CNPJ validado: prévia revisável, sugestões de nome/endereço em Locais.
- [x] Campos editáveis; proteção de edições manuais e cancelamento de consultas.
- [x] Defaults de produto ativos, preservando escolhas manuais e rascunhos.
- [x] Rota preenche endpoints, informa distância e é limpa quando incompatível.
- [x] Contexto empresa/filial e quick-create preservados; combobox por ID.
- [x] Propostas novas sem tipo de veículo livre; catálogo inicial validado,
  duplicatas de grafia rejeitadas e associação técnica futura documentada.
- [x] APIs públicas simuladas nos testes, sem dependência externa da suíte.
- [ ] NCM opcional e código IBGE persistente: avaliados e adiados, fora da entrega.
- [ ] Autofill de legal_name/trade_name em CRUD de Empresas/Filiais: integração
  disponível, mas esses CRUDs ainda não existem; não foram criados nesta fase.

Contratos de integração, políticas e limites em [SMART_FORMS.md](SMART_FORMS.md).
Resultados e evidências em [validação 2C.1](validation/smart-forms/README.md).
Comparação e seleção continuam somente propostas, não implementadas.

## Fase 2 — Demandas, Bids e propostas (continuação após 2C)

- Já implementados: Demandas e Bids, filtros e detalhes; relação `Demand 1:N Bid`;
  convites, oportunidades, envio e consulta de propostas da Transportadora.
- Implementar comparação e seleção de proposta com trilha de auditoria.
- Definir transições de rodadas, reabertura e republicação antes de codificá-las;
  a divisão de uma necessidade permanece uma possibilidade futura.

Critério de conclusão futuro: fluxo de criação da Demanda até seleção de proposta funciona entre
os dois perfis, com testes de regras, permissões e múltiplos Bids por Demanda.

### Proposta da próxima fase — comparação e seleção (não implementada)

Partida: Bid → Propostas recebidas → Comparação → Análise → Seleção →
Preparação para contratação. Só iniciar após o aceite da Fase 2C.

- Telas: propostas recebidas do SHIPPER (`145:5860`) com escolha de rodada,
  comparação dos valores/capacidade/veículo/validade/disponibilidade, análise e
  confirmação fundamentada da seleção; detalhe da demanda (`145:5806`) com
  decisão registrada. Minhas propostas (`145:7025`) mostra apenas o resultado
  da própria transportadora. Consultar LIVE antes de alterar as telas.
- Banco: migration futura para ampliar CHECKs de estado (hoje Proposal aceita
  somente SUBMITTED e Bid DRAFT/OPEN/CLOSED), registrar decisão com Bid,
  proposta, autor, data e justificativa e preservar os termos selecionados.
  Proposta de uma seleção ativa por Bid, com unicidade e FK garantindo que a
  proposta pertence ao mesmo Bid; confirmar essa cardinalidade antes de codificar.
  Serializar seleções concorrentes em transação. Não criar contrato nesta fase.
- Endpoints propostos sob `/api/v1`: reutilizar `GET /bids/{id}/proposals`;
  `GET /bids/{id}/comparison`; `POST /proposals/{id}/select` com justificativa
  e controle de versão; `GET /bids/{id}/selection` para decisão e histórico.
  Repetição idêntica deve ser idempotente; seleção concorrente incompatível, 409.
- Autorização: somente SHIPPER autorizado na empresa/filial dona da Demanda
  compara e decide; CARRIER lê sua própria proposta/resultado, sem preços dos
  concorrentes. ADMIN de catálogos não ganha poder de decisão operacional.
- Estados candidatos: SUBMITTED → SELECTED ou NOT_SELECTED após decisão;
  UNDER_REVIEW somente se houver análise persistida. Expiração deve considerar
  validade real. Negociação, retirada, reversão e reabertura exigem definição
  explícita antes de adicionar estados ou transições. Nomes da UI seguem Figma.
- Critério proposto: seleção humana justificada entre propostas elegíveis,
  considerando custo total, capacidade, veículo, disponibilidade e validade;
  menor preço não implica vitória automática. Preço por tonelada apenas quando
  a unidade permitir, sem conversão implícita. Confirmar momento da decisão,
  capacidade parcial, empate e tratamento de expiradas antes de implementar.
- Contrato futuro: referenciar decisão, proposta, Bid, Demanda, empresas e
  filiais e condições aceitas preservadas. Selecionar não equivale a contratar;
  mudanças posteriores no cadastro não devem reescrever os termos aceitos.

## Fase 3 — Contratação e documentos operacionais

- Gerar contrato a partir da seleção, preservando referências à Demanda,
  ao Bid, à proposta, às empresas e às filiais.
- Implementar listas e detalhes de contratos para cada perfil.
- Implementar CT-es vinculados aos contratos e documentos da Transportadora.
- Integrar documentos ao Supabase Storage com autorização pela API.

Conclusão: contrato rastreável até sua origem, acesso correto por perfil e
documentos protegidos. Testar contratação e autorização de arquivos.

## Fase 4 — Faturas, auditorias e pendências

- Implementar faturas com múltiplos CT-es por meio de `invoice_ctes`.
- Aplicar `UNIQUE (cte_id)` no banco e validação transacional na API.
- Definir o ciclo de cancelamento e eventual reassociação antes de implementá-lo,
  preservando histórico fora da tabela de associação corrente.
- Implementar auditoria dos valores contratados, CT-es e faturas.
- Gerar e tratar pendências, responsáveis, severidade, status e SLA.
- Implementar filtros específicos e estados de cada módulo.

Conclusão: fluxo Contrato → CT-es → Fatura → Auditoria → Pendência funciona;
testes cobrem duplicidade de faturamento, inclusive concorrência, cálculos e
permissões. Nenhum CT-e pode ser faturado simultaneamente em duas faturas.

## Fase 5 — Gestão e visão operacional

- Completar dashboards por perfil com dados reais dos módulos disponíveis.
- Implementar gestão de transportadoras, empresa e filiais.
- Completar administração de usuários, perfis, permissões e logs.
- Implementar notificações, configurações, meu perfil e ajuda conforme escopo
  documentado e frames LIVE, sem inventar integrações externas.

Conclusão: indicadores refletem as operações e navegação, filtros e permissões
permanecem coerentes com cada perfil.

## Fase 6 — Inteligência e análise preditiva

- Definir dataset, fontes, variáveis, qualidade dos dados e métricas do TCC.
- Implementar preprocessamento, treino, avaliação e predição em `backend/app/ml/`
  com pandas e scikit-learn, separados da camada HTTP.
- Expor estimativa de frete pela API e implementar os frames LIVE correspondentes.
- Manter estimativa de mercado e piso regulatório ANTT como conceitos distintos;
  verificar fontes e regras vigentes antes de implementar o cálculo regulatório.
- Definir fontes e escopo para prospecção e Chatbot PROA antes de implementar
  essas funcionalidades; não simular respostas como dados reais.

Conclusão: modelo avaliado com métricas e limitações documentadas, predição
reproduzível e testes de preprocessamento/API; interface usa resultados reais.

## Fase 7 — Validação integrada e entrega do TCC

- Validar o fluxo completo com dados de demonstração identificados como tais.
- Revisar responsividade, acessibilidade, console e fidelidade visual.
- Executar testes de fluxos críticos, isolamento de empresas e perfis.
- Documentar implantação, configuração, migrações, operação e limitações.
- Preparar ambiente de demonstração e evidências para o TCC.

Conclusão: fluxo principal demonstrável, verificações relevantes aprovadas e
documentação suficiente para reproduzir o ambiente e os resultados.

## Critérios transversais

Para cada tela: consultar design context, screenshot e assets no MCP do Figma;
usar apenas V2 LIVE; implementar; executar; comparar visualmente e corrigir.
Preservar componentes reutilizáveis, terminologia em português e separação de
perfis. Contemplar loading, vazio, erro, sucesso e acesso negado quando aplicável.

Uma tela não está concluída apenas porque compila. Validar interações,
responsividade, ausência de erros relevantes no console e fidelidade ao Figma.
Priorizar testes de regras de negócio e fluxos críticos, com mudanças e commits
focados. Evoluir em fluxos completos, sem implementar todas as telas de uma vez.
