# Sprint de entrega — evidências progressivas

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
