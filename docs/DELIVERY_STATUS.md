# PROA — entrega final em andamento

Atualizado em 06/10/2026. Não confundir testes controlados com aceite real.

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

## Bloqueios reais e limite do aceite

1. Não há `docs/TCC`, PDF do TCC, CSV/parquet histórico ou artefato treinado no
   repositório. `backend/app/ml/__init__.py` é a única implementação ML anterior.
   O banco contém apenas 2 contratos, 6 CT-es e 5 faturas (nenhuma aprovada).
   Esse conjunto de desenvolvimento não sustenta treinamento/avaliação de mercado.
   Frame LIVE 145:7396 consultado. É necessário indicar os arquivos/dados e a metodologia antes de entregar
   previsão validada e reproduzível. Pergunta enviada ao usuário, sem resposta.
2. A regra/tabela ANTT adotada no TCC não foi fornecida. Não usar coeficientes
   inventados nem confundir estimativa de mercado e piso regulatório.
3. O fluxo atual proíbe editar composição de cobrança enviada e condições de
   contrato ativo. A fatura sintética legada continua divergente. Tratamento não
   autoriza reescrever esses registros; o procedimento de regularização precisa
   preservar esse histórico. O teste positivo altera apenas fixtures isoladas,
   nunca contratos reais para forçar uma aprovação.
4. Sessão Chrome assistida anterior não está disponível nesta execução. Aceite
   real de Pendências e E2E completo até aprovação permanecem pendentes.

## Demais blocos

Análise preditiva/ANTT: telas agora acessíveis em `/app/intelligence/predictions`
e `/app/intelligence/antt`, com campos Material, seleção de cadastros reais,
revisão local de parâmetros e estados explícitos de indisponibilidade. Frames
145:7396, 145:7474 e 163:10943 consultados via MCP. Previsão, treinamento,
tabela regulatória e cálculo backend ainda não implementados; nenhum resultado fake.
A existência das telas não representa entrega funcional dos cálculos.
Prospecção, Chatbot, Empresa CARRIER, administração restante, dashboards finais
com agregados e revisão integral ainda não entregues. Não considerar o sistema
finalizado com base no avanço de A–C. IMAP real também continua sem aceite.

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
- Empresa CARRIER, Administração essencial, agregados finais e E2E integral seguem
  em execução. Dataset condiciona somente treinamento final, nunca esses módulos.
