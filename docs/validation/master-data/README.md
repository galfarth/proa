# Fase 2C — Cadastros e contexto organizacional

Registro inicial de validação técnica em 25/09/2026. Atualização de fechamento
em 29/09/2026: ver [resultados e aceite](closure.md).
Fase 2C aprovada: fluxo completo com as duas contas reais, sem mocks, concluído.
A evidência atual está em [live/result.json](live/result.json). As contagens
abaixo preservam o registro inicial de 25/09; o relatório de fechamento contém
os resultados finais: 47 testes frontend, 51 backend e 1 remoto.

## Escopo entregue

- Cadastros privados de locais, produtos, embalagens e rotas por empresa,
  com busca, paginação, edição e ativação/inativação.
- Consulta de unidades e tipos de veículo globais; manutenção restrita a ADMIN
  pela API e pela interface administrativa implementada em 28/09/2026.
- Seleção explícita de empresa/filial quando há múltiplas opções, cache por
  identidade/contexto e limpeza na saída.
- Seletores com busca, paginação, hidratação por ID e cadastro rápido privado.
- Demandas e propostas referenciam os cadastros; textos e referências legadas
  permanecem preservados. Veículo é opcional, sem conversão automática de unidades.
- Fluxo Embarcador: demanda, rascunho, Bid, publicação e propostas recebidas.
  Fluxo Transportadora: oportunidades, proposta e consulta das próprias propostas.
- Menu agrupado e ação global de nova demanda somente no contexto Embarcador.

## Correções finais

A API local estava usando a conexão direta IPv6 do Supabase, indisponível na
rede da validação. O `.env` ignorado passou a usar o session pooler do mesmo
projeto. A API foi recarregada e as consultas aos dois perfis ativos passaram.
Nenhuma senha, credencial privilegiada ou alteração de banco foi versionada.

O formulário de demanda agora é reiniciado ao trocar de empresa/filial. Isso
impede que uma publicação parcialmente concluída reaproveite o ID do rascunho
do contexto anterior. O teste cobre falha ao criar o Bid, troca de filial e
criação de um novo rascunho sem PATCH no registro anterior.

O roteiro assistido foi adaptado aos seletores por ID e cadastro rápido.
Ele recebe e-mails por variáveis de ambiente; as senhas são digitadas somente
no navegador pelo operador. Na rodada inicial de 25/09 não foi executado. O fechamento de 29/09 usou
automação assistida no Chrome com as duas contas reais e verificações adicionais.

## Verificações históricas — 25/09/2026

| Verificação | Resultado |
| --- | --- |
| Build / TypeScript e ESLint | Aprovados |
| pytest local | 39 aprovados; teste remoto ignorado por padrão |
| Ruff / formatação | Aprovados |
| PostgreSQL real, fluxo transacional com rollback | 1 aprovado |
| Alembic remoto / código | Ambos em `20260924_0004`, head único |
| Playwright, execução final com um worker | 27 aprovados; processo encerrado com código 0 |
| Script assistido | Sintaxe e lint na rodada inicial; fluxo real concluído no fechamento de 29/09 |

O teste remoto cria cadastros, demanda, Bid e proposta dentro de uma transação,
verifica publicação, visibilidade e preço por tonelada e desfaz tudo ao terminar.
Ele exercita serviços e PostgreSQL; não substitui login real ponta a ponta.
Os testes de navegador usam respostas simuladas de Auth/API.

A primeira execução teve dois timeouts de responsividade; ambos passaram ao
serem repetidos. Uma execução paralela posterior aprovou os 27 testes, mas
travou ao encerrar e foi interrompida. A execução final com um worker e limite
global de 120 segundos aprovou os 27 testes e terminou normalmente em 1,4 minuto.

Cobertura: perfis, sessão/F5/logout, acesso negado, isolamento por empresa,
FKs e rota incompatível, inativação e histórico, cadastros globais controlados,
CRUD, filtros, paginação, cadastro rápido e recuperação após falha de publicação.

Capturas em `catalogs/` cobrem 1440, 1024, 768 e 390 px; `quotation/` e
`dashboard/` cobrem 1600, 1440, 1366, 1024 e 768 px. Foram inspecionadas as
capturas de operação em 1440 px e produtos em 390 px nesta revisão. As demais
são evidências automatizadas; não representam uma revisão visual individual
completa. Referências Figma anteriores estão em `../demands-bids/`.

## Reprodução

```sh
# backend/
.venv/bin/pytest -q
.venv/bin/ruff check .
.venv/bin/ruff format --check .
PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_remote_quotation.py -q --tb=no
.venv/bin/alembic current
.venv/bin/alembic heads

# frontend/
npm run build
npm run lint
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --workers=1 --global-timeout=120000
```

## Limites e próximos passos

- Validar o fluxo completo com contas reais pelo roteiro em
  [Demandas/Bids](../demands-bids/README.md).
- Manutenção global ADMIN implementada; detalhes em [Administração](admin/README.md).
- Revisão visual das telas solicitadas realizada em 29/09; referências,
  adaptações e limites em [fechamento](closure.md).
- Comparação/seleção de propostas, contratos, documentos, auditorias,
  pendências e inteligência pertencem às próximas etapas do plano.
- Preservação imutável da publicação está
  [proposta separadamente](../../BID_SNAPSHOT_PROPOSAL.md), sem implementação.
