# Estado atual — 17/10/2026

Este resumo prevalece sobre as notas históricas abaixo.

- Ciclo financeiro real: FAT-2026-000002 aprovada para pagamento, R$ 51.840,00,
  pendência resolvida e histórico de R$ 80,00 preservado.
- Códigos, frota/capacidades, painéis analíticos e exportações implementados.
- Chatbot Groq contextual validado na conta SHIPPER real, sem SQL livre ou
  envio de registros ao provedor. Dashboard com filtros compactos responsivos.
- 156 testes backend locais e 1 PostgreSQL transacional; 95 frontend.
  Build/lint/Ruff aprovados; Alembic local/remoto 20261016_0019.
- ANTT persistida: 272 pares oficiais, cinco conferências oficiais e histórico real.
  Vigência confirmada até 17/10; atualização exige revisão, distância exige conferência
  humana. Evidências em `docs/validation/antt-official/REPORT.md`.
- Pendências do escopo mestre: CSV/treinamento ML, criação/convite de contas,
  matching detalhado demanda/frota e métricas sem dados suficientes.
  Não declarar o escopo mestre integralmente concluído.

## Histórico de entregas

# PROA — entrega final em andamento

Atualizado em 09/10/2026. Não confundir testes controlados com aceite real.

## Formulários

MaterialField é o contêiner outlined compartilhado. Labels permanecem flutuadas,
inclusive nos controles nativos de data/select; isso evita colisão com valores e
mantém a identidade PROA. Sem MUI/dependência adicional. TextField, PasswordInput,
Field operacional, SearchableSelect e formulários de cadastro/quick-create usam
esse contêiner. Estados focus/hover/disabled/readonly/error, required e ajuda.
Erros nativos ficam junto ao campo. Erros estruturados 422 são preservados na API
e mapeados em campos de Demanda, Proposta e cadastros quando há localização.
Moeda da proposta/valor-alvo usa apresentação BRL e string decimal na API;
resumos preservam `money`/`quantity` existentes. Checkboxes, código OTP e controles
da barra de navegação mantêm suas funções específicas.

Referência: https://m3.material.io/components/text-fields/guidelines
A mudança de campos foi autorizada expressamente sobre o desenho anterior.
Login LIVE consultado via Figma MCP; estrutura e assets existentes preservados.

## Auditorias explicáveis

DTO deriva classificação, título, esperado/encontrado, impacto, sugestão de
responsável, orientação e vínculos das evidências imutáveis. Valores monetários
continuam Decimal. Análises antigas informam ausência de dado histórico quando
não foi preservado; não recebem informações atuais inventadas como históricas.
Bloqueios aparecem primeiro, com explicação da aprovação desabilitada e acesso
à criação de pendência. Casos ambíguos exigem escolha explícita do perfil.

## Pendências

Fluxo: Fatura → Auditoria → Divergência → Pendência → Tratamento → Reauditoria
→ aprovação explícita para pagamento, somente quando a nova análise permitir.

- Uma pendência por audit_item; repetição da criação retorna a mesma pendência.
- SHIPPER abre a partir de impedimento da última análise, define perfil, severidade
  e prazo opcional; contexto é derivado, sem copiar formulário ou snapshot.
- OPEN/IN_PROGRESS/RESOLVED/CANCELLED, LOW/MEDIUM/HIGH/CRITICAL.
- CARRIER lê somente pendências atribuídas à sua empresa/filial e perfil.
- Assumir, responder, resolver, cancelar e reauditar exigem revisão explícita.
- Cancelamento reservado ao SHIPPER; assumir/resolver reservados ao perfil
  responsável. Histórico registra ator/data/mensagem. Sem exclusão física.
- Encerrar não altera CT-e, contrato, auditoria ou fatura. Reauditoria recalcula;
  comentário não é evidência de correção fiscal. Sem integração SEFAZ/pagamento.
- Figma LIVE 145:6473, 145:6537, 145:7242, 152:11491, 212:16976 consultados.
- Migration 20261005_0013: issues/issue_events, FKs/constraints, unicidade,
  RLS e nenhum grant anon/authenticated. Head remoto/local iguais, sem drift.

## Pendências atuais de aceite

- Treinamento e avaliação final aguardam o CSV real no caminho documentado.
  Infraestrutura ML, ANTT, Prospecção e Chatbot já estão implementados.
- E2E real aguardando sessão SHIPPER/CARRIER nesta execução.
- Regularização de cobrança enviada exige decisão explícita: devolver para
  correção com histórico ou manter imutável e emitir nova cobrança. Não se
  alteram contratos aceitos nem CT-es fiscais para forçar aprovação.

## Demais blocos

ANTT/Preditiva, Prospecção e Chatbot implementados; limitações e metodologia em
INTELLIGENCE.md. Empresa CARRIER e Administração essencial implementadas.
IMAP real continua sem aceite; importação XML local é o fluxo da demonstração.

## Verificação

Suíte completa frontend: 81 cenários aprovados; novas verificações de campos,
Pendências em ambos os perfis e quatro larguras. Build/TypeScript e lint.
Backend: 106 cenários locais aprovados, incluindo ciclo positivo com fixture;
integração PostgreSQL transacional aprovada. Regressões finais de Auditorias, Pendências, campos e Auth aprovadas após
os ajustes. Persistem avisos de tamanho de bundle e duas depreciações de testes. Ruff global e formatação aprovados. Revisões 0008/0009 receberam somente
ordenação de imports e quebra de literais, com igualdade dos valores SQL
verificada por AST; nenhuma revisão nem operação SQL foi alterada.
Evidências: `validation/sprint/material-login-*`, `issues-{perfil}-{largura}`.

## Commits por bloco

- `8585ffe` — campos Material, máscara BRL e erros de campo.
- `174cf88` — divergências explicáveis por evidência.
- `50de350` — Pendências e migração 0013.

Os módulos posteriores não foram declarados concluídos: a execução alcançou
Análise Preditiva e encontrou ausência dos insumos necessários. Aguardando o
caminho dos dados/TCC solicitado durante a implementação, sem fabricar previsão.

## Correções dos anexos — 06/10/2026

- Tratativa: ações em coluna, contidas no painel, inclusive quando aberta.
- Combobox: removida margem antiga que separava a borda da label Material.
- Auditoria: condição TOTAL explica o valor fechado e o volume desta entrega;
  não apresenta preço/t derivado como condição contratada e não repete a base.
- Regressões verificam os limites dos botões e a posição da label na borda.

Validação desta revisão: build e lint aprovados; 82 testes frontend aprovados;
106 backend aprovados, 1 teste remoto omitido; Ruff aprovado. Sem migrations novas.

## Fechamento — Inteligência e loading, 08/10/2026

- ANTT: coeficientes oficiais SUROC 22/2026, A/B/C/D; cálculo Decimal e memória
  completa, frontend conectado, enquadramento confirmado pelo usuário.
- Preditiva: infraestrutura pronta para CSV real, sem dataset fake/modelo vencedor.
  CLI temporal, baseline/RLM/SVR/MLP, quatro métricas, model card e inferência.
- Prospecção: histórico autorizado da filial, filtros objetivos, convite persistente.
- Chatbot: intents determinísticos com consultas reais autorizadas e fallback.
- Loading: mesmo AuthLayout/hero do login durante autenticação; componente
  compartilhado animado e reduced-motion para estados de espera operacionais.
- Checks: 113 backend aprovados, um teste remoto omitido; Ruff aprovado.
  86 frontend aprovados; build/lint aprovados. Evidências em validation/intelligence.
- Sem migration neste bloco. Ainda não houve aceite real destas novas telas.
- Registro anterior: Empresa CARRIER, Administração e agregados foram concluídos em 09/10; E2E integral segue
  em execução. Dataset condiciona somente treinamento final, nunca esses módulos.

## Validação de 09/10/2026

- Empresa CARRIER: endereço/autofill, contato, cobertura, veículos estruturados,
  filiais autorizadas, confirmação e persistência após refresh.
- ADMIN: usuários existentes, vínculos, empresas/filiais, integrações configuradas,
  logs, permissões efetivas; perfil próprio, ajuda e alertas para cada contexto.
- Dashboard: agregados reais por empresa/filial e perfil, isolamento testado.
- 117 testes backend passaram, 1 remoto opt-in não executado; Ruff aprovado.
- 88 testes frontend passaram; build e lint aprovados. Loading compartilhado
  ampliado para consultas auxiliares; verificação direcionada posterior registrada
  no relatório de administração.
- Migration local/remota 20261008_0014, sem drift. Upgrade/downgrade/upgrade
  verificados em transação revertida antes da aplicação definitiva.
- Não declarar aceite final antes do E2E real. Novos convites de contas Auth não
  fazem parte da manutenção de contas existentes entregue nesta rodada.

## Atualização — 13/10/2026

Ciclo financeiro de demonstração regularizado com contas reais e XML substituto
sanitizado: FAT-2026-000002 APPROVED_FOR_PAYMENT, R$ 51.840,00, pendência original
RESOLVED. Auditoria anterior de R$ 80,00 e composição original preservadas.
Evidências: [validação financeira](validation/final-e2e/README.md).
A aprovação não realiza pagamento. Este aceite não conclui as ampliações do
prompt mestre: códigos globais, frota, BI analítico e revisão ANTT continuam
pendentes até suas implementações e validações específicas.

## Chatbot Groq — 16/10/2026

- Implementado Groq como provedor externo principal (`openai/gpt-oss-20b`), com consentimento por mensagem e consultas internas preservadas.
- Chave exclusivamente no backend; timeout, limites locais, mensagens de falha e nenhum fallback pago.
- Validação: backend 140 aprovados/1 ignorado; frontend 95 aprovados; build/lint/Ruff aprovados. Sem migration.
- Chamada real validada em 16/10/2026: HTTP 200, `AI_GUIDANCE`, fonte `GROQ`, modelo `openai/gpt-oss-20b`; pergunta genérica sem dados empresariais. Sem erro de autenticação ou limite nessa chamada; franquia restante não verificada.
- Detalhes e configuração em `docs/INTELLIGENCE.md`. Substitui a configuração OpenAI ativa documentada anteriormente.

## Contas — 17/10/2026

Infraestrutura de convites e aceitação implementada, com escopo empresa/filial,
revogação e histórico. 164 testes backend, 11 frontend focados e um fluxo
PostgreSQL transacional passaram; build/lint/Ruff aprovados; head 0020.
Entrega SMTP e aceitação reais ainda pendentes da chave administrativa.
Ver `validation/invitations/REPORT.md`. Não representa aceite integral.

## Fechamento adicional — 17/10/2026

Esta atualização prevalece sobre os contadores históricos acima.

| Módulo | Situação comprovada | Pendência | Commit |
|---|---|---|---|
| Convites | Escopo, aceitação, revogação e testes implementados; migration 0020 aplicada | Chave administrativa ausente; envio/aceitação reais não executados | 803658f |
| Demanda/frota | Restrições estruturadas, avaliação na cotação e snapshot; consulta autenticada CARRIER retornou PARTIAL com conferência obrigatória | Repetir E2E integral das novas exigências com ambos os perfis | 9953686 |
| Preditiva | Preflight de schema, qualidade, procedência e split temporal; treinamento bloqueado sem dados auditáveis | CSV real e declaração de procedência ausentes; nenhum modelo treinado nesta rodada | 566e938 |
| ANTT | Origem/destino por rota, versões e memória persistidas; 272 coeficientes conferidos novamente contra o ato oficial | Cobertura confirmada 30/09–17/10; versões anteriores não importadas, datas sem cobertura bloqueadas | 503ba05 |
| Indicadores/financeiro | API CARRIER real respondeu; FAT-2026-000002 permanece APPROVED_FOR_PAYMENT, auditoria final sem diferença | E2E integral novo ainda não repetido | d7893bc e histórico financeiro |

Qualidade: 174 testes backend passaram (1 PostgreSQL opt-in separado), 100 testes
frontend passaram, build/lint/Ruff passaram. Teste PostgreSQL final: primeira
execução falhou com erro SQLAlchemy sem traceback detalhado; repetição com
traceback passou em 6,65s, sem mudança de código. Head local/remoto: 20261017_0021.

A sessão real disponível estava autenticada como Transportadora; uma segunda
janela foi aberta para o Embarcador. Após atualizar a página, os KPIs CARRIER
carregaram sem o estado de indisponibilidade. Não substituir esse teste de leitura
pela alegação de um novo E2E completo. Nenhum deploy ou push foi realizado.

Para treinamento: fornecer `backend/app/ml/data/raw/fretes_historicos.csv` e
`fretes_historicos.source.json`, conforme `INTELLIGENCE.md`. Para convites:
configurar `SUPABASE_SERVICE_ROLE_KEY` somente no backend/.env, redirects e SMTP
conforme `validation/invitations/REPORT.md`; depois validar entrega e aceitação
com o novo destinatário autorizado. Nenhum convite foi enviado nesta rodada.

## Sessões reais — 18/10/2026

Nova Demanda→Bid→Proposta com conferência obrigatória→Seleção→Contrato ACTIVE
validada pelas APIs autenticadas dos dois perfis. CARRIER bloqueada na comparação
(403); envio sem conferência bloqueado (422). Contrato conferido nas duas telas
após navegação. Evidências em `validation/closure-2026-10-18/REPORT.md`.
Novo trecho financeiro não repetido: este cenário possui referências municipais
incompletas para gerar o XML coerente. Dados não foram inventados. Fatura anterior
reconsultada e ainda aprovada, com histórico preservado. Convite real e treinamento
continuam dependentes das configurações/dados externos já documentados.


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

## Auditoria geral e suíte final — 19/10/2026

Esta seção e os cinco relatórios PROA em `docs/PROA_*.md` são o retrato mais
recente; retificam explicitamente as pendências históricas de convite e os
contadores anteriores, sem apagá-los.

- Convite real aceito, CARRIER ativo e primeiro login posterior confirmados; ver
  `validation/invitations/real-acceptance-20261019.json`.
- Backend: 196 passed, 1 skipped; integração PostgreSQL opt-in: 1 passed.
- Frontend: 100 passed; lint, TypeScript e build aprovados; Ruff aprovado.
- Alembic: current/head 20261017_0021; check sem drift.
- Financeiro real em desenvolvimento: FAT-2026-000003 divergente, devolvida,
  corrigida por substituição documental, reenviada, reauditada e aprovada para
  pagamento. Nenhum pagamento executado; XMLs sanitizados.
- ANTT validada somente entre 30/09 e 19/10/2026; fora da janela, bloqueia.
- Treinamento exploratório CONAB reproduzível; sem modelo operacional promovido.
- Matriz TCC atualizada: `docs/TCC2_RASTREABILIDADE.md`; 23 módulos e 33
  funcionalidades avaliados — 24 concluídas/validadas, 7 parciais, 1
  implementada mas não validada, 1 bloqueada externamente, nenhuma ausente.
- Sem P0 identificado. O TCC explicita objetivos OE2 e OE4: previsão operacional
  permanece parcial e avaliação pós-implementação com usuários logísticos não foi
  encontrada. Cancelamento automático CT-e/SEFAZ não é requisito dos RF aprovados
  consultados e não é bloqueador acadêmico. Produção não liberada.
- Painel acadêmico agora exibe métricas do experimento retrospectivo real; API
  segue `MODEL_NOT_TRAINED` para não gerar previsão para entrada atual. Mudança
  validada: 5 testes backend, 1 E2E frontend, Ruff, TypeScript, lint e build.
- A documentação detalhada, evidências, comandos e limitações está em
  `PROA_AUDITORIA_GERAL.md`, `PROA_PENDENCIAS_FINAIS.md`,
  `PROA_RELATORIO_DE_TESTES.md`, `PROA_ACEITE_ACADEMICO.md` e
  `PROA_GUIA_DE_DEMONSTRACAO.md`, mais `TCC2_RASTREABILIDADE.md`.
