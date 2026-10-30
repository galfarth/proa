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
de propostas. A Fase 2D abaixo registra o avanço de comparação/seleção;
contratação permanece futura.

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
Comparação e seleção seguem na Fase 2D abaixo.

## Fase 2D — Comparação e seleção de propostas

- [x] FK composta coerente, UNIQUE de referência e seleção ativa única por Bid.
- [x] Migration `20261002_0005` revisada e aplicada ao Supabase; heads iguais.
- [x] Comparação via API com fatos objetivos, empate sem recomendação automática.
- [x] Seleção com justificativa, snapshot e atualização transacional dos estados.
- [x] Reversão com motivo, histórico preservado e bloqueio por vínculo contratual.
- [x] Interface SHIPPER: filtros, ordenação, comparação de 2–4 e confirmação.
- [x] Detalhe com decisão/histórico e “Preparar contratação” desabilitado.
- [x] CARRIER visualiza apenas o resultado próprio.
- [x] Testes automatizados e regressões; validação visual 1600/1366/1024/768.
- [ ] Fechamento do fluxo real com contas SHIPPER/CARRIER — em validação.

Evidências e limites: [validação 2D](validation/proposal-selection/README.md).
Seleção parcial, múltiplas vencedoras, scoring e recomendação automática não
fazem parte desta versão. Nenhum Contrato foi implementado.

### Próxima fase recomendada — Contratação

Criar Contrato a partir de uma seleção ativa, usando o snapshot aceito;
preservar referências à decisão, proposta, Bid, Demanda e empresas/filiais.
Garantir criação única/idempotente, autorização por empresa e bloqueio de
reversão após contratação. Listagem/detalhe por perfil e estados contratuais
precisam ser definidos nessa fase. CT-es e demais módulos permanecem posteriores.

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

## Sprint de entrega — A a F

A: comparação/seleção implementadas; modalidades SEALED/TARGET/RANKING,
TOTAL/PER_TON/PER_TRIP e SPOT/SCHEDULED_VOLUME/PERIOD_CONTRACT persistidas
por Bid (`20261002_0006`). TARGET divulga apenas o alvo; RANKING apenas a
posição de preço própria, preservando sigilo dos concorrentes. Base financeira
continua valor total; a interpretação por viagem aguarda definição.
Validação com login real permanece pendente; teste PostgreSQL transacional aprovado.
B–F: Contratos, CT-es/Documentos, Faturas, Auditorias e Pendências em execução
sequencial; não considerar concluídos até os respectivos registros de validação.

Bloco B implementado: listagem/detalhe por perfil, filtros, preparação a partir da
seleção, edição de vigência, ativação e cancelamento controlado. Migration
`20261002_0007` aplicada; 90 testes backend e 2 cenários frontend de Contratos
aprovados, com integração PostgreSQL transacional. Login E2E continua pendente.

### Sprint — bloco C implementado
- [x] CT-es manuais vinculados ao contrato, saldo e chave única.
- [x] Listagem/detalhe e filtros básicos; Documentos CARRIER com isolamento.
- [x] Migration 0008, testes locais e PostgreSQL transacional.
- [ ] Validação final com sessão real no navegador (login aguardado).

### Correção obrigatória de entrega — 03/10/2026 (em validação)

- [x] Verificado banco remoto: 0009 já aplicada; preservada sem reescrita.
- [x] 0010 corrige faturamento CARRIER, estados, numeração e idempotência.
- [x] 0011 acrescenta caixa de XML e preservação dos dados importados.
- [x] Upload e adaptador IMAP usam CteImportService; associação explícita.
- [x] CARRIER cria/edita DRAFT, revisa e envia; SHIPPER consulta recebidas.
- [x] Proteção compartilhada de navegação, contexto, logout e formulários.
- [ ] Fechar regressão completa e comparação visual após correções.
- [x] Validar XML → associação → cobrança → recebimento com sessões reais
  (04/10/2026, XMLs sintéticos, FAT-2026-000001; evidências no relatório da sprint).
- [ ] Configurar caixa de e-mail real da filial e validar sincronização.
- [ ] Commit de Faturas condicionado à validação real solicitada.
- [ ] Depois fechar Auditorias e Pendências com confirmação/proteção global.

Não interpretar a existência de testes simulados como aceite com contas reais.

### Auditorias — recorte implementado em 04/10/2026

- [x] Análise de fatura enviada, evidências imutáveis e histórico por execução.
- [x] Comparações Decimal; indefinições de preço bloqueiam aprovação.
- [x] Aprovação explícita da última análise, com rechecagem das evidências.
- [x] Listagem, detalhe, indicadores reais e filtros contextuais SHIPPER.
- [x] Integração pela fatura e isolamento CARRIER/empresa/filial.
- [x] Migration 0012 aplicada, RLS/grants e Alembic check verificados.
- [x] Testes locais, navegador e PostgreSQL transacional.
- [x] Validação da auditoria com sessão SHIPPER real em 05/10/2026: FAT-2026-000001 divergente, quatro bloqueios e aprovação desabilitada; evidências em `docs/validation/sprint/audit-live-*`.
- [ ] Pendências vinculadas aos itens e fluxo de resolução — próxima entrega.

SLA e aprovação com ressalva não foram inventados: SLA aparece não definido,
e divergências impeditivas bloqueiam aprovação conforme DOMAIN.md.

## Entrega final — 06/10/2026

- [x] Bloco A: componentes compartilhados outlined, labels e estados; BRL.
- [x] Bloco B: DTOs de divergência, orientação, impacto e bloqueio explicado.
- [x] Bloco C: Pendências por perfil, histórico e reauditoria explícita; testes.
- [ ] Aceite real SHIPPER/CARRIER do ciclo de Pendências e aprovação final.
- [x] Infraestrutura preditiva implementada; treinamento final aguarda CSV real.
- [x] ANTT: Portaria SUROC 22/2026, coeficientes oficiais e cálculo Decimal.
- [x] Prospecção, Chatbot, Empresa CARRIER, administração essencial e agregados reais.
- [ ] Revisão integral e E2E final.

Registro objetivo, insumos faltantes e limites: [DELIVERY_STATUS.md](DELIVERY_STATUS.md).

## PROA Visual 2 — 07/10/2026

- [x] Tokens e apresentação compartilhada: shell, navegação, cabeçalhos,
  tabelas, filtros/chips, cards, badges, skeleton, dialogs e combobox.
- [x] Dashboards com dados atuais dos módulos disponíveis; removidas fixtures
  de métricas/prioridades. Distribuição por status sem biblioteca adicional.
- [x] Revisão dos módulos implementados e preservação dos campos Material,
  permissões, confirmações e unsaved changes guard.
- [x] Capturas 1600 e verificações 1366/1024/768 em `validation/visual-2/`.
- [x] Inteligência funcional; somente treinamento final depende do dataset.

O registro de 06/10 que inclui dashboards reais como pendentes foi superado para
os indicadores disponíveis; agregados não expostos pela API não são inventados.
Administração essencial e Empresa CARRIER têm rotas operacionais desde 09/10.

## Fechamento obrigatório — 08/10/2026

A ausência do CSV condiciona somente o treinamento final. Não bloqueia ANTT,
Prospecção, Chatbot, Empresa, Administração, Dashboard ou E2E.

- [x] Infraestrutura ML: schema, limpeza, split temporal, baseline/RLM/SVR/MLP,
  métricas, model card, persistência e inferência sem previsão fictícia.
- [x] Fonte oficial ANTT 22/2026 obtida; A/B/C/D versionadas, cálculo Decimal.
- [x] Testes e revisão visual da integração ANTT/Preditiva (aceite real pendente).
- [x] Prospecção e convite persistente para Bid; testes de isolamento.
- [x] Chatbot com intents autorizados; testes das perguntas mínimas.
- [x] Empresa CARRIER e administração essencial (contas existentes, empresas/filiais, perfil, integrações, logs, permissões efetivas e catálogos).
- [x] Agregados finais por empresa/filial, sem fixtures na aplicação.
- [ ] E2E integral com contas reais e regularização da cobrança.
- [ ] Treinamento e avaliação final com CSV real.

Detalhes e limites em `INTELLIGENCE.md`.

## Administração e indicadores — 09/10/2026

Migration 20261008_0014 aplicada após teste transacional de upgrade/downgrade;
head local/remoto iguais e `alembic check` sem drift. Usuários existentes podem
ser editados/bloqueados e vinculados; provisionamento de novas contas Auth por
convite não está implementado. Perfis fixos: SHIPPER/CARRIER/ADMIN, sem concessão
arbitrária. Ajuda e alertas são funcionais e derivados de dados disponíveis.

## Regularização e expansão solicitada — 13/10/2026

- [x] Devolução de fatura divergente, motivo, autoria e snapshot preservado.
- [x] Reenvio registra conclusão da correção; aprovação continua condicionada à auditoria.
- [x] Teste integrado de XML substituto: divergência R$ 80,00 → correção documental → aprovação, preservando evidência anterior.
- [x] Regularização real FAT-2026-000002: XML substituto, reenvio, pendência resolvida e aprovação por R$ 51.840,00 em 13/10/2026.
- [x] Códigos comerciais atômicos, imutáveis e compatíveis com registros legados (0016/0017).
- [x] Catálogo ampliado, implementos ADMIN, capacidades comerciais e frota individual, migration 0018 e testes.
- [x] Capacidade comercial validada com CARRIER após refresh (15/10).
- [x] Dashboards analíticos, exportações e comparativos por período.
- [x] Integração opcional OpenAI e assistente flutuante autorizado (chamada externa depende de configuração).
- [x] Revisão da fonte ANTTlegis e simplificação do simulador base A/B/C/D; memória expansível.
- [ ] Validação integral das ampliações e treinamento com CSV real quando disponível.

Os testes automatizados não substituem o aceite operacional real pendente.

- [x] Assistente flutuante por perfil, conversa de sessão, consultas reais e opção OpenAI explícita.
- [x] Adapter Responses API com timeout, limites, configuração server-only e testes de privacidade.
- [x] Chamada externa real: Groq HTTP 200 substitui OpenAI sem crédito.

### Evolução analítica — 15/10/2026

- [x] Painel operacional por período, coorte anterior, valores contratuais e faturados.
- [x] Distribuições de estados, conversão observada e frota individual atual.
- [x] Exportação CSV/Excel autorizada e detalhamento com navegação às faturas.
- [x] Capacidade comercial validada pela conta CARRIER no banco real após refresh.
- [x] Resumo administrativo e filtros analíticos de interface.
- [ ] Encerrar validação real do painel SHIPPER e E2E integral final.

Fórmulas e limites em `ANALYTICS.md`; não considerar o escopo analítico inteiro
concluído por estes incrementos.

- [x] Resumo administrativo com contagens reais e eventos persistidos, restrito a ADMIN.
- [ ] Convites/criação de contas e telemetria administrativa não entregues por este resumo.

- [x] Painel SHIPPER validado no banco real com filtro de fatura aprovada e Excel.
- [x] Filtros analíticos de veículo por ID e estados de contrato/fatura; limpar preserva período.
- [x] Filtro analítico de transportadora na interface. Métricas sem base confiável seguem indisponíveis.

- [x] Filtro analítico por transportadora vinculada a contratos/faturas autorizados.

- [x] Recuperação de falha transitória de perfil sem redigitar senha; validada na sessão SHIPPER real.
- [x] Deduplicação de eventos da mesma sessão para preservar telas/formulários.

## Chatbot Groq — 16/10/2026

- Implementado Groq como provedor externo principal (`openai/gpt-oss-20b`), com consentimento por mensagem e consultas internas preservadas.
- Chave exclusivamente no backend; timeout, limites locais, mensagens de falha e nenhum fallback pago.
- Validação: backend 140 aprovados/1 ignorado; frontend 95 aprovados; build/lint/Ruff aprovados. Sem migration.
- Chamada real validada em 16/10/2026: HTTP 200, `AI_GUIDANCE`, fonte `GROQ`, modelo `openai/gpt-oss-20b`; pergunta genérica sem dados empresariais. Sem erro de autenticação ou limite nessa chamada; franquia restante não verificada.
- Detalhes e configuração em `docs/INTELLIGENCE.md`. Substitui a configuração OpenAI ativa documentada anteriormente.

## Fechamento incremental — 16/10/2026

- [x] Chatbot contextual Groq com consultas autorizadas, sem SQL livre.
- [x] Explicação de fatura/auditoria e resumo financeiro local.
- [x] Dashboard com filtros compactos e critérios adicionais recolhidos.
- [x] SHIPPER real: contratos via chatbot e fatura regularizada conferidos.
- [x] 149 testes backend locais e PostgreSQL transacional aprovado separadamente.
- [x] 95 testes frontend; build/lint/Ruff; revisão 1600/1366/1024/768.
- [x] Alembic local/remoto 20261015_0018; nenhuma migration nova.
- [ ] Treinamento final: CSV real ausente.
- [ ] Criação/convite de contas Auth: integração administrativa e envio pendentes.
- [ ] Matching detalhado demanda/frota por implemento, eixos e restrições.

Essas pendências não são consideradas concluídas pelo fechamento deste incremento.

## Integração oficial ANTT — 17/10/2026

- [x] 272 pares A/B/C/D oficiais, documento integral/hash e metadados persistidos.
- [x] Migration 20261016_0019 testada/aplicada; head local = remoto.
- [x] Decimal por vigência, origem/destino, fonte rodoviária, retorno e pedágio.
- [x] Memória imutável, histórico por filial, cinco conferências oficiais e fluxo real.
- [x] Catálogo CARRIER corrigido; indicador vazio de SLA substituído por dado real.
- [x] Atualização controlada com falha segura, sem publicar automaticamente atos novos.
- [ ] Versões anteriores a 30/09/2026 não importadas; datas sem cobertura bloqueadas.
- [ ] Atos futuros exigem revisão/importação; confirmação atual até 17/10.
- [ ] Sem validação automática do trajeto: distância requer conferência humana.

Evidências: `docs/validation/antt-official/REPORT.md`. Não é homologação ANTT.

### Fechamento adicional — contas (17/10/2026)

- [x] Infraestrutura de convites, escopo empresa/filial e bloqueio de escalada.
- [x] Primeiro acesso real por identidade Supabase, sem ativação demonstrativa.
- [x] Migration 0020, teste transacional PostgreSQL e aplicação em desenvolvimento.
- [x] Testes automatizados de criação, aceitação, revogação e isolamento.
- [ ] Entrega e aceitação reais do convite: chave administrativa/SMTP a configurar.
- [x] Compatibilidade detalhada demanda/frota na cotação (implementação abaixo).
- [ ] Treinamento final: `backend/app/ml/data/raw/fretes_historicos.csv` ausente.

### Compatibilidade e preditiva — progresso de 17/10/2026

- [x] Compatibilidade detalhada demanda/frota integrada à cotação, com restrições
  explícitas, casos parciais, bloqueio de violações conhecidas e snapshot.
- [x] Migration 0021 revisada/testada/aplicada em desenvolvimento.
- [x] Testes backend/frontend de compatível/parcial/incompatível e isolamento.
- [ ] Validação autenticada das novas exigências no E2E real final.
- [x] Preflight de dataset com schema, qualidade, hash e declaração de procedência.
- [ ] Treinamento final RLM/SVR/MLP: CSV real continua ausente.


## Encerramento técnico — 19/10/2026 (estado mais recente)

Esta seção atualiza os estados históricos anteriores. Relatório e matriz de aceite: [validação final](validation/final-acceptance-2026-10-19/REPORT.md).

- E2E financeiro novo **APROVADO em desenvolvimento real**: FAT-2026-000003, divergência R$ 80, devolução, substituição XML, reenvio R$ 51.840, pendência resolvida e aprovação para pagamento; FAT-2026-000002 preservada.
- Convites implementados/testados automaticamente; envio/aceite real **BLOQUEADO** por ausência de SUPABASE_SERVICE_ROLE_KEY.
- CSV CONAB e procedência recebidos: 868 linhas, 846 aceitas, 22 rejeitadas; baseline/RLM/SVR/MLP treinados exploratoriamente, sem promoção a produção. RLM melhor na validação; produção **BLOQUEADA** por limites de cobertura.
- ANTT: 272 coeficientes oficiais conferidos; cobertura confirmada 30/09–19/10/2026; outras datas bloqueadas.
- Checks novos: backend 187 passed + 1 skipped; PostgreSQL opt-in 1 passed; frontend 100 passed; build/lint/Ruff aprovados; Alembic local/remoto 20261017_0021, sem migration nova.
- Aceite integral **BLOQUEADO**, não 100% concluído; sem deploy, pagamento ou emissão fiscal.


### Separação formal do aceite — continuação de 19/10/2026

- **A — Funcional:** aprovado no escopo operacional demonstrado, com ressalva de onboarding por convite; limitação de ML produtivo não bloqueia funcionalidades aprovadas.
- **B — Financeiro/autenticação:** financeiro e contas existentes aprovados; convite real ainda bloqueado por credencial/acesso e comprovação de entrega/aceite.
- **C — Normativa:** aprovada somente na cobertura confirmada 30/09–19/10/2026.
- **D — Científica:** experimento exploratório documentado, RLM candidata preservada; testes adicionais de rotas inéditas e estabilidade executados, sem homologação operacional.
- **E — Produção:** não liberada e deploy não autorizado.

Suporte às chaves modernas SUPABASE_SECRET_KEY e legadas implementado/testado; SMTP/template/expiração/redirect remotos dependem de acesso ao painel. Nesta continuação: 32 testes backend direcionados + 2 frontend passaram, Ruff aprovado; suíte completa anterior preservada, sem repetição. Ver adendo do [relatório](validation/final-acceptance-2026-10-19/REPORT.md).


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

## Auditoria integral — estado definitivo verificado em 19/10/2026

O encerramento e a matriz atualizados estão em [PROA_AUDITORIA_GERAL.md](PROA_AUDITORIA_GERAL.md), com evidências em [PROA_RELATORIO_DE_TESTES.md](PROA_RELATORIO_DE_TESTES.md), [PROA_PENDENCIAS_FINAIS.md](PROA_PENDENCIAS_FINAIS.md), [PROA_ACEITE_ACADEMICO.md](PROA_ACEITE_ACADEMICO.md) e [PROA_GUIA_DE_DEMONSTRACAO.md](PROA_GUIA_DE_DEMONSTRACAO.md). Esta seção prevalece sobre checklists históricos desatualizados anteriores, preservados como registro de progresso.

- [x] Fluxo financeiro de demonstração concluído e reauditado; convite real aceito e primeiro login confirmado.
- [x] Suítes finais desta execução: backend 196 passed/1 skipped; frontend 100; Ruff, lint, TypeScript, build e Alembic check aprovados; PostgreSQL opt-in 1 passed.
- [x] Dataset CONAB validado e experimento baseline/RLM/SVR/MLP reproduzível; sem promoção operacional.
- [x] Compatibilidade de frota integrada à cotação; ANTT utiliza tabela oficial persistida com bloqueio fora de 30/09–19/10/2026.
- [ ] Fechar aceite acadêmico definitivo cotejando rubrica da banca: previsão operacional promovida e ingestão de eventos de cancelamento CT-e só são bloqueadores se fizerem parte dos requisitos obrigatórios.
- [ ] Produção: não liberada; requer ambiente, revisão operacional/segurança e autorização explícita. Nenhum deploy feito.

## Códigos automáticos de cadastros (20/10/2026)

- [x] Cadastros mestres e filiais recebem códigos no backend por contador
  atômico no PostgreSQL, com escopo por empresa para dados privados.
- [x] O formulário apresenta o campo somente leitura e mostra o código
  definitivo após salvar; quick-create seleciona o registro persistido.
- [x] Códigos legados permanecem inalterados; inativação não libera números.
- [x] Unidades usam o símbolo para determinar suporte na cotação; seus novos
  códigos gerados não substituem os códigos existentes.
- [x] Revisão Alembic `602f9ebde364` aplicada no Supabase em 21/10/2026, após
  autorização; revisão remota confirmada e códigos das filiais verificados.

### Revisão funcional da prospecção — 30/10/2026

- [x] Redesenho autorizado: contexto, busca, evidências, seleção e convite.
- [x] Corrigir combinação de critérios e retirar cobertura de teste da busca pública.
- [x] Identificar dados não confirmados; preservar escopo e contrato da API.
- [x] Validar regressão: 534 backend aprovados / 2 opt-in ignorados; 133 E2E aprovados.
- [ ] Publicação remota: conexão Netlify exige reautenticação; falta API pública HTTPS.

Detalhes e pendências reais em `final-acceptance/PROSPECCAO_2026-10-30.md`.
