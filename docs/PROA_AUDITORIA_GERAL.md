# PROA — Auditoria geral do sistema

**Auditoria executada em 19/10/2026.** Esta auditoria descreve evidência disponível no repositório e ambiente de desenvolvimento; não é certificação, auditoria independente de segurança ou autorização de produção. Os relatórios históricos continuam preservados e são citados abaixo.

## Escopo e método

Inventariados frontend React/TypeScript/Vite, backend FastAPI/SQLAlchemy, rotas, modelos, serviços, migrations Alembic, testes, documentação e evidências de integração. Foram executados os testes completos, build e verificações estáticas descritos em [PROA_RELATORIO_DE_TESTES.md](PROA_RELATORIO_DE_TESTES.md). Banco de desenvolvimento PostgreSQL foi validado no teste opt-in. Não houve escrita em produção, pagamento, emissão fiscal, envio adicional de convite ou deploy.

A rastreabilidade compara o código com os objetivos, RF/RNF e regras registrados em `TCC2_Gabriel_Alfarth - v3.docx`; as correspondências são detalhadas em [TCC2_RASTREABILIDADE.md](TCC2_RASTREABILIDADE.md). As telas/prints antigos presentes nessa versão foram ignorados, conforme orientação do autor. Não foi encontrada evidência no workspace de uma rubrica adicional de avaliação da banca.

## Matriz integral por módulo

Os status usam exclusivamente a taxonomia solicitada. “Evidência” aponta para código, relatório ou execução; testes com mocks e cenário real são distinguidos.

| Módulo | Funcionalidade | Status | Evidência | Pendência | Prioridade |
|---|---|---|---|---|---|
| Auth | Login, logout, sessão e perfil | CONCLUÍDO E VALIDADO | `backend/app/api/routes/auth.py`; testes backend; login real documentado em `docs/validation/invitations/real-acceptance-20261019.json` | Revisar políticas do Supabase antes de produção | P2 |
| Auth | Recuperação/reset de senha | IMPLEMENTADO, MAS NÃO VALIDADO | Rotas/telas Auth; suíte frontend | Não foi executada recuperação com e-mail real nesta auditoria | P2 |
| Auth | Convite, aceitação, membership e primeiro login | CONCLUÍDO E VALIDADO | Registro sanitizado de aceite real; `docs/validation/invitations/REPORT.md`; testes de expiração, duplicidade e isolamento | Configuração de SMTP/template/redirect deve ser confirmada no ambiente de publicação | P2 |
| Auth | Perfil e autorização ADMIN/SHIPPER/CARRIER | CONCLUÍDO E VALIDADO | Dependências/serviços backend e testes de autorização; teste remoto PostgreSQL | Revisão de segurança independente não executada | P2 |
| Multiempresa | Isolamento tenant e filial | CONCLUÍDO E VALIDADO | Testes API e PostgreSQL; relatórios E2E/invites | Aplicar revisão externa antes de produção | P2 |
| Dashboard | SHIPPER e CARRIER com agregados reais | CONCLUÍDO E VALIDADO | `backend/app/api/routes/analytics.py`; `frontend/src/features/dashboard`; testes/isolamento | Métricas sem amostra exibem vazio; confirmar indicadores desejados pela banca | P2 |
| Dashboard | ADMIN | PARCIAL | Página e endpoints administrativos existentes | Cobertura analítica e telemetria operacional limitadas | P2 |
| Dashboard | Filtros, atualização e drilldown | PARCIAL | Implementações por módulo; testes de dashboard | Nem todo KPI possui drilldown/exportação uniforme | P2 |
| Demandas | Cadastro, edição e publicação de Bid | CONCLUÍDO E VALIDADO | Rotas demand/quotation; E2E em `docs/validation/final-acceptance-2026-10-19/REPORT.md` | Nenhuma crítica identificada | — |
| Bids | Estratégias, propostas e filtros | CONCLUÍDO E VALIDADO | Rotas quotation/proposal; testes completos | Nenhuma crítica identificada | — |
| Seleção | Comparação, seleção única, snapshot e reversão | CONCLUÍDO E VALIDADO | Serviços/modelos e testes de transição; E2E histórico | Nenhuma crítica identificada | — |
| Frota | Catálogo e compatibilidade da operação | CONCLUÍDO E VALIDADO | `docs/validation/fleet-compatibility/REPORT.md`; cenários compatible/partial/incompatible e bloqueio API | Capacidades são declaradas, não certificadas; matching de disponibilidade real é limitado | P2 |
| Contratos | Geração por seleção, estado, saldo e acesso | CONCLUÍDO E VALIDADO | E2E financeiro: contrato persistido e ativo; API e testes | Assinatura/execução jurídica fora do escopo implementado | P3 |
| CT-e | Importação XML, vínculo, duplicidade e substituição | CONCLUÍDO E VALIDADO | Parser e fluxo financeiro real com fixtures sanitizadas; testes | Integração SEFAZ não implementada; XML demo não é fiscal | P2 |
| CT-e | Evento fiscal de cancelamento | PARCIAL | Parser trata estados suportados; modelo bloqueia documento cancelado | Recepção/consulta automatizada de eventos SEFAZ não implementada; não consta como RF aprovado no TCC consultado | P2 |
| Faturas | Composição com múltiplos CT-es e envio/devolução | CONCLUÍDO E VALIDADO | FAT-2026-000003 real em ambiente dev; histórico e evidência financeira | Não há pagamento real | — |
| Auditoria | Conferência, divergência, bloqueio, reauditoria e aprovação | CONCLUÍDO E VALIDADO | E2E financeiro; API real e trilha de auditoria preservada | Aprovação é “para pagamento”; integração bancária fora do escopo | — |
| Pendências | Criação, atribuição, tratamento e histórico | CONCLUÍDO E VALIDADO | E2E e testes de permissões/transições | SLA não configurado é indicado, sem inventar prazo | — |
| ANTT | Coeficientes oficiais, cálculo e memória | CONCLUÍDO E VALIDADO | 272 coeficientes/5 cenários comparados; `docs/validation/antt-official/REPORT.md` | Cobertura comprovada somente 30/09–19/10/2026; distância exige confirmação; fora da cobertura bloqueia corretamente | P2 |
| Preditiva | Pipeline, validação e treinamento exploratório CONAB | CONCLUÍDO E VALIDADO | CSV real, 846 aceitos/22 rejeitados; métricas e diagnósticos em `docs/validation/final-acceptance-2026-10-19/REPORT.md` | Não representa CT-e nem garante previsão operacional | P2 |
| Preditiva | Previsão operacional integrada e modelo promovido | PARCIAL | UI exibe resultados retrospectivos reais; API de nova operação mantém `MODEL_NOT_TRAINED` | RF34–35: dados não sustentam previsão operacional nem comparação ANTT numérica coincidente | P1 |
| Chatbot | Consultas internas autenticadas e isolamento | CONCLUÍDO E VALIDADO | `backend/app/api/routes/chat.py`; testes por perfil e relatório de validação | Responde apenas intents suportadas; sem SQL arbitrário | P2 |
| Chatbot | Assistência Groq | CONCLUÍDO E VALIDADO | Integração server-side; chamada real HTTP 200 documentada em `docs/INTELLIGENCE.md`/`docs/DELIVERY_STATUS.md` | Disponibilidade e limites dependem do provedor | P2 |
| Prospecção | Pesquisa objetiva de transportadoras e convite ao Bid | CONCLUÍDO E VALIDADO | Rotas/services de prospecting e testes; evidência em `docs/IMPLEMENTATION_PLAN.md` | Indicadores refletem apenas histórico existente | P2 |
| Cadastros | Locais, produtos, embalagem, unidades, veículo e rotas | CONCLUÍDO E VALIDADO | Master Data, Smart Forms e testes de IDs/relacionamentos | Catálogos precisam de curadoria operacional contínua | P2 |
| Empresa CARRIER | Dados empresariais, cobertura e capacidades | CONCLUÍDO E VALIDADO | `docs/validation/fleet-compatibility/REPORT.md`; testes e telas | Homologação documental formal não existe | P2 |
| Administração | Usuários, empresas/filiais, integrações e logs | CONCLUÍDO E VALIDADO | Telas/rotas e sessão ADMIN de desenvolvimento documentada | Configuração de integrações externas depende do operador | P2 |
| Administração | Ajuda e notificações | PARCIAL | Ajuda informativa e agregados/alertas existentes | Não há inbox completo com estado lido/não lido | P3 |
| Avaliação acadêmica | Usabilidade com usuários do contexto logístico | PARCIAL | TCC2 v3 documenta entrevistas de descoberta, mas não foi localizada avaliação pós-implementação da solução. O texto introdutório do Apêndice A contém menção incongruente a FHIR/microsserviços e referências quebradas | OE específico: coletar tarefas e avaliação real por usuários logísticos, documentar protocolo e resultados; revisar o trecho incongruente antes da entrega | P1 |
| Avaliação acadêmica | Qualidade das estimativas | PARCIAL | Experimento offline avaliado e métricas expostas na UI; não estima nova operação | OE específico: documentar limites e, para previsão operacional, obter base point-in-time e validar externamente | P1 |
| UI global | Navegação, loading, formulários e responsividade principal | CONCLUÍDO E VALIDADO | 100 E2E frontend; evidências visuais arquivadas em `docs/validation/` | Não foi feita inspeção manual de cada combinação página/viewport nesta execução | P2 |
| E-mail | Convites reais | CONCLUÍDO E VALIDADO | Convite emitido, aceite, conta ativa e login real corroborados | SMTP/redirect de eventual ambiente de produção deve ser configurado | — |
| Produção | Deploy, monitoração e operação | BLOQUEADO POR DEPENDÊNCIA EXTERNA | Nenhum deploy executado; decisão separada do aceite acadêmico | Requer autorização do usuário e preparação de ambiente | P3 |

## Arquitetura observada

Frontend React + TypeScript + Vite consome API centralizada. FastAPI organiza endpoints e serviços de domínio, SQLAlchemy mantém persistência PostgreSQL e Alembic versiona schema. Supabase fornece PostgreSQL/Auth/Storage; perfis e escopo de empresa são validados pelo backend. XML é analisado no backend. ML fica isolado em `backend/app/ml`. Chatbot não executa SQL criado pelo modelo: intents/consultas internas são controladas e a assistência externa recebe contexto minimizado.

## Integridade e segurança observadas

- `.env` local permanece ignorado. O exemplo versionado contém placeholders, sem chave de projeto real.
- Não foi encontrado segredo no diff revisado. O scan de nomes e padrões está registrado no relatório de testes; nenhum segredo foi impresso.
- Migrações atuais e teste de integração PostgreSQL passaram; sem drift Alembic.
- A suíte tem cobertura de autorização, estados financeiros, histórico, duplicidade e isolamento multiempresa.
- Esta execução não é pentest, auditoria de RLS independente nem teste de carga. Não alegar certificação de segurança.

## Contagem da matriz

Contagem conferida automaticamente na tabela acima: **23 módulos e 33 funcionalidades — 24 CONCLUÍDO E VALIDADO, 7 PARCIAL, 1 IMPLEMENTADO MAS NÃO VALIDADO, 1 BLOQUEADO POR DEPENDÊNCIA EXTERNA e 0 NÃO IMPLEMENTADO**. Nenhuma linha está marcada FORA DO ESCOPO ACADÊMICO. Cancelamento/eventos SEFAZ é P2, não bloqueador acadêmico identificado nos RF aprovados. Não converter estes números em percentual de conclusão.

## Evidências principais

- [Aceite técnico de 19/10/2026](validation/final-acceptance-2026-10-19/REPORT.md)
- [Cenário financeiro ponta a ponta](validation/final-e2e/README.md)
- [Convite real e isolamento](validation/invitations/REPORT.md)
- [Frota e compatibilidade](validation/fleet-compatibility/REPORT.md)
- [ANTT oficial e limites](validation/antt-official/REPORT.md)
- [Plano de implementação](IMPLEMENTATION_PLAN.md)
