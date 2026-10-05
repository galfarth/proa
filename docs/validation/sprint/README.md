# Sprint de entrega — evidências progressivas

## Aceite da auditoria real — 05/10/2026

- Sessão SHIPPER confirmada na empresa de desenvolvimento. A análise já estava
  executada ao retomar; foi preservada, sem criar outra auditoria.
- `AUD-2026-FBEA5F94` da `FAT-2026-000001`: R$ 20,00, dois CT-es e quatro
  bloqueios (`ROUTE` e `PRICING_BASIS` em cada documento).
- A rota legada do contrato não coincide com a rota completa do XML. O contrato
  TOTAL não define rateio para os documentos parciais; esperado/impacto ficam
  não calculáveis. Não foi inventado preço nem alterado contrato para aprovação.
- Botão “Aprovar para pagamento” desabilitado; navegação até a fatura e histórico
  conferida. PostgreSQL confirmou auditoria/fatura DIVERGENT, ambos os CT-es
  divergentes e `approved_at` nulo. Nenhum pagamento realizado.
- Detalhe em 1440/1024/768/390 px sem overflow e sem erros JavaScript capturados
  durante essa validação. Captura desktop inspecionada.
- Evidências: `audit-live-result.json`, `audit-live-detail-{largura}.png` e
  `audit-live-invoice.png`. Este aceite cobre o caso divergente sintético;
  aprovação positiva permanece coberta pelos testes controlados.

## Auditorias — implementação e validação técnica em 04/10/2026

- Frames LIVE `145:6352`/`145:6415` consultados por MCP, com contexto,
  screenshots e assets; ícones existentes reutilizados e KPI danger original
  salvo localmente (24 × 24 px). Listagem/detalhe inspecionados em 1440 px;
  testes verificaram detalhe em 1600/1440/1366/1024/768/390 e lista em
  1440/768/390, sem overflow. Capturas `audit-detail-*`/`audits-list-*`.
- API, histórico, filtros, cálculo Decimal e aprovação explícita implementados.
  Mudanças nas fontes, mesmo sem mudança do total, exigem nova análise.
- 102 testes locais backend aprovados, incluindo cinco de Auditorias.
  77 testes frontend aprovados, incluindo três de Auditorias. Build/TypeScript
  e ESLint aprovados. Ruff/formatação de app/tests e da nova migration aprovados.
- PostgreSQL transacional inclui envio da fatura, auditoria divergente e
  idempotência, com rollback. Alembic current: `20261004_0012`; check sem drift.
- Confirmados RLS ativo e ausência de SELECT/INSERT/UPDATE/DELETE para
  anon/authenticated em `audits` e `audit_items`.

Limites: sessão SHIPPER real validada em 05/10/2026, conforme registro acima;
a aprovação positiva foi validada nos testes controlados. Nenhuma Pendência foi criada automaticamente.
TOTAL parcial/PER_TRIP sem definição permanecem não calculáveis; SLA sem regra
e aprovação com ressalva do protótipo não foram implementados. O motor não
certifica validade fiscal. Alertas gerais de bundle, dependências de testes e
lint das migrations antigas permanecem os registrados abaixo.

## Aceite do fluxo real de faturamento — 04/10/2026

Fluxo XML → associação → cobrança → recebimento validado com sessões reais
CARRIER/SHIPPER, FastAPI e PostgreSQL, sem mocks. Documentos exclusivamente
sintéticos, conforme [fixtures](fixtures/README.md).

- Fatura `FAT-2026-000001`, estado `SUBMITTED`, total R$ 20,00 e vencimento
  16/10/2026. PostgreSQL confirmou envio e exatamente dois vínculos em
  `invoice_ctes`: CT-es `900000101` e `900000102`.
- CARRIER visualizou a cobrança enviada; SHIPPER encontrou a mesma fatura na
  lista e abriu o detalhe, com documentos, valores e status correspondentes.
- Detalhe SHIPPER sem ação “Revisar e enviar”; nenhuma operação de pagamento
  ou aprovação financeira foi realizada.
- Detalhe real verificado em 1600, 1440, 1366, 1024 e 768 px, sem overflow da
  página. Nenhum `pageerror` durante essa navegação e verificação de larguras.
- Aviso de rascunho salvo deixou de aparecer após envio; teste de regressão
  acrescentado. Resumo financeiro não herda mais altura mínima excessiva.
- Build/TypeScript, ESLint e os dois cenários de Faturas passaram após os
  ajustes finais. Resultados anteriores: 97 testes backend locais, um remoto,
  73 testes frontend da suíte completa e três de CT-es após a nova regressão.

Evidências: `billing-live-result.json`, `billing-live-imports.png`,
`billing-live-carrier.png` e `billing-live-shipper-{largura}.png`.
A captura CARRIER precede a correção do aviso de rascunho; a captura SHIPPER
e os testes posteriores refletem o código final.

Este aceite cobre o fluxo operacional testado. Sincronização IMAP real,
comparação visual integral, Auditorias e Pendências permanecem pendentes.
Não certifica validade fiscal dos XMLs nem aprovação de pagamento.

## Retomada — 04/10/2026

Validação das alterações em andamento de importação XML, faturamento CARRIER
e proteção contra descarte de formulários:

- Backend: 97 testes locais aprovados (excluindo o teste remoto opt-in).
- PostgreSQL: teste transacional remoto aprovado, com rollback; revisão
  `20261003_0011` confirmada pelo teste. Esse cenário ainda cria o CT-e pelo
  serviço interno legado, portanto não comprova importação XML ponta a ponta.
- Frontend: TypeScript/build e ESLint aprovados; 73 testes Playwright aprovados
  com um worker. As respostas de autenticação/API desses cenários são simuladas.
- Ruff e formatação de `app/` e `tests/` aprovados após correção de imports e
  formatação nos três arquivos de Auditoria em andamento, sem mudança de regra.
- Ruff global ainda aponta cinco problemas de estilo nas migrations 0008/0009.
  Revisões aplicadas foram preservadas. A formatação das migrations passa.
- API iniciada e `/api/v1/health` respondeu HTTP 200. Isso não substitui o
  aceite funcional. Build mantém aviso de bundle acima de 500 kB; pytest
  mantém dois avisos de depreciação das dependências de testes.

Permanecem pendentes: comparação visual final com Figma; XML → associação →
cobrança → recebimento com sessões reais; sincronização de caixa IMAP real.
O roteiro `frontend/scripts/validate-billing-live.mjs` foi iniciado para login
assistido no Chrome. Não há aceite real nem commit de Faturas nesta retomada.
Auditorias e Pendências continuam sem fechamento.

Avanço da sessão assistida:

- Login CARRIER real confirmado; upload dos dois XMLs sintéticos e associação
  explícita ao contrato realizados pela interface, sem mock de API/Auth.
- Encontrado e corrigido filtro incorreto no seletor da importação:
  `company_id` representa o Embarcador em `/contracts`; o importador CARRIER
  agora envia `carrier_company_id`. Acrescentado nome acessível ao seletor.
- Novo teste de regressão reproduz a lista vazia com o filtro errado e valida
  seleção, revisão e associação. Os três testes de CT-es passaram; build/lint
  novamente aprovados. A suíte completa anterior tinha 73 cenários.
- Banco confirmado: dois CT-es de 10 t/R$ 10,00, sem fatura; saldo do contrato
  passou de 280 t para 260 t. Detalhes dos dados sintéticos em
  [fixtures](fixtures/README.md). Evidência: `billing-live-imports.png`.
- Corrigido o roteiro assistido, que aceitava `/new` como detalhe e confundia
  a aba “Enviada” da listagem com status de envio. Agora exige rota com UUID,
  status dentro de `.invoice-detail` e título com número FAT. O logout prematuro
  não conta como validação; a captura produzida nessa etapa foi descartada.
- Figma MCP consultado para `145:6202` e `145:6277`, com screenshots/contexto.
  Ajuste isolado em Faturas remove alturas mínimas excessivas herdadas e usa
  proporção 2,2:1 entre CT-es e pré-auditoria; em telas menores os painéis empilham.
  Dois cenários de Faturas passaram novamente; captura de 768 px inspecionada.
  Comparação visual completa e módulos de auditoria permanecem pendentes.

## A — Bids/seleção

Commit `3cabf6a`. Backend 88 testes; 7 cenários relevantes de interface;
Supabase transacional aprovado. Heads em 0006 ao fechar o bloco. Modalidades
persistidas com defaults compatíveis, TARGET divulga alvo e RANKING posição própria.
Sem cálculo por viagem até definição da quantidade/base; total anterior preservado.

## B — Contratos

Migration 0007 revisada (FKs, UNIQUE, Numeric, JSONB, índices, RLS/grants),
aplicada após testes locais. Downgrade recusa descartar contratos existentes.
90 testes backend, 2 frontend novos; build/lint/Ruff e integração transacional
Supabase aprovados. Criação a partir do snapshot, repetição idempotente,
autorização SHIPPER/CARRIER e bloqueio real de reversão testados.

Figma MCP consultado para 145:5936, 145:6001, 212:10882, 145:7103, 152:10842,
276:10908, incluindo contexto/screenshots/assets. Ícone de filtros original
baixado; shell existente reutilizado. Evidências contracts-{perfil}-{list/detail}.png;
1600/1366/1024/768 verificados sem overflow de página. Sem assinatura eletrônica.

Login real no Chrome pendente. Evidências acima usam cenários controlados;
não representam validação ponta a ponta com sessões reais.

## C — CT-es / Documentos
Migration 0008 somente ctes, FKs/índices/UNIQUE/Numeric revisados; downgrade protege documentos existentes. 91 testes backend e 2 cenários frontend novos aprovados; Ruff/build/lint aprovados. Supabase transacional validou cadastro, saldo e leitura CARRIER. Figma MCP: 145:6063, 145:6137, 212:10927, 145:7168, 152:11175. Evidências ctes-{perfil}-{list/detail}.png; larguras 1600/1366/1024/768 sem overflow. Cadastro manual substitui ação XML do protótipo conforme escopo autorizado.
