# Validação dos cadastros operacionais da Eleva — 23/10/2026

## Resultado implementado

- Catálogo esperado: 9 produtos e 4 embalagens.
- Compatibilidades: carga idempotente com 36 relações produto–embalagem.
- CLORETO: a carga escolhe como canônico o registro com histórico, preserva as 15 demandas vinculadas e inativa somente duplicata sem uso.
- IBC: capacidade nominal de 1.000 L, dimensão `VOLUME`; não há conversão implícita para quilogramas.
- Conversão volume–massa: bloqueada sem densidade confirmada e respectiva fonte no produto.
- COAGRIL: destino corrigido para Bonfinópolis de Minas/MG por resolução no catálogo IBGE; nenhum município é criado manualmente.
- Contato operacional de demonstração: Gabriel Schroeder Alfarth, telefone 47999692842 e e-mail em branco, separado do destinatário fiscal.

## Enriquecimento real aplicado

- Clientes consultados: 20.
- CNPJs ativos confirmados: 16.
- Endereços fiscais completos criados separadamente: 16.
- Pendentes de confirmação: 4 (COPLACANA, COAGRIL, COOPERCITRUS e PMG COMERCIAL).
- Erros na execução: 0.
- Evidência detalhada, incluindo CNPJ, matriz/filial, endereço, código IBGE, fonte e data: `eleva-cnpj-enrichment-applied-2026-10-23.json`.

Os endereços fiscais foram registrados como endereços de faturamento. Endereços operacionais e destinos existentes não foram sobrescritos.

## Testes executados

- Backend completo: 228 aprovados, 1 ignorado.
- Testes específicos de catálogo, IBC, conversão, duplicidade, contato e integração da API: incluídos na suíte acima.
- Ruff nos arquivos alterados: aprovado.
- Frontend ESLint: aprovado, sem avisos.
- Frontend TypeScript e build Vite: aprovados.
- Compilação Python de aplicação, scripts e migration: aprovada.
- Migrations: banco de desenvolvimento atualizado até `20261023_0029`.
- Interface autenticada: 9 produtos e 4 embalagens carregados em Cadastros; no novo Bid, CLORETO apresentou as quatro embalagens compatíveis.
- Segunda execução idempotente: 0 criados, 0 atualizados, 76 reutilizados, 0 conflitos e 0 pendências.

## Pendências e bloqueios

1. COPLACANA, COAGRIL, COOPERCITRUS e PMG COMERCIAL exigem confirmação humana de matriz/filial; nenhuma associação foi inferida por semelhança de nome.
2. O fluxo completo de publicação de um Bid não foi concluído porque isso criaria uma operação real de demonstração; os seletores autenticados foram validados até produto, embalagem e unidade.
3. O build informa apenas recomendação de divisão do bundle principal, sem falha de compilação.
