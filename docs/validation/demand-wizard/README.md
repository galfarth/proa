# Validação do fluxo de nova demanda

Esta revisão aprimora a criação e publicação de demandas sem alterar as regras
do domínio. As referências LIVE consultadas foram `145:5677` (Operação),
`145:5705` (Condições comerciais) e `145:5735` (Transportadoras).

O fluxo agora orienta a pessoa pelos três passos, permite voltar a etapas já
visitadas, valida os campos com mensagens junto aos controles e apresenta uma
revisão antes da publicação. Na escolha de transportadoras há busca, seleção e
remoção dos resultados visíveis, contador de selecionadas e estado sem
resultados. O salvamento como rascunho envia a criação/atualização da Demanda e
do Bid como `DRAFT`, sem publicar a cotação.

As capturas atualizadas de Operação, Condições comerciais e Transportadoras
estão em `docs/validation/master-data/quotation/shipper/`, nos arquivos
`operation-*`, `commercial-*` e `publish-*`. O teste de navegador verifica
layout sem overflow em 1600, 1440, 1366, 1024 e 768 px. Os cenários de navegador
interceptam a API e comprovam comportamento da interface; não representam um
novo teste de ponta a ponta com banco real.

## Verificações

- `npm run typecheck` — aprovado.
- `npm run lint` — aprovado.
- `npm run build` — aprovado; Vite mantém o aviso já conhecido de chunk JavaScript acima de 500 kB.
- `npm run test:e2e -- tests/quotation.spec.ts tests/master-data.spec.ts` — 7 testes aprovados; API interceptada nos testes.
- Fluxos cobertos: publicação e navegação subsequente, validação inline, retorno entre etapas sem perda de campos, quick-create, persistência de Bid rascunho, isolamento do contexto e sessão CARRIER.

Não foi executada uma nova gravação em Supabase nem alterado backend ou schema.
