# Fase 2C — revisão visual representativa

Revisão concluída em 28/09/2026. Escopo: listas de cotação, operação da nova
demanda, resumos do Bid/proposta e filtros. Não constitui aceite visual integral
da Fase 2C nem validação com contas reais.

## Referências e evidências

Consultados via Figma MCP `get_design_context`, com screenshot e referências
de assets, no arquivo oficial `3sTAHtR8M4jTfuAKDDvKXa`:

| Node | Referência |
| --- | --- |
| `145:5599` | Demandas e Bids — LIVE |
| `145:5677` | Nova demanda — Operação — LIVE |
| `145:5735` | Publicar Bid — LIVE (revisão do resumo) |
| `145:6863` | Oportunidades — LIVE |
| `145:6995` | Enviar proposta — LIVE |
| `145:7025` | Minhas propostas — LIVE |
| `212:10832` | Overlay Filtros — Demandas e Bids |
| `276:10812` | Overlay Filtros — Oportunidades Transportadora |
| `276:10860` | Overlay Filtros — Minhas Propostas Transportadora |

Os seis frames LIVE são as referências principais; os três overlays,
anteriormente registrados em `../demands-bids/`, são referências suplementares
dos filtros. A skill `figma-design-to-code` foi consultada antes do MCP.

Foram inspecionadas as capturas existentes de `quotation/` em 1440 px das oito
telas principais da revisão (sem o resumo de publicação acrescentado depois).
Também foram inspecionadas: operação/proposta em 768 px, listas
de demandas/propostas em 768 px, oportunidades em 1024 px, filtros de
demandas/oportunidades em 768 px e filtros de propostas em 1024 px.
As referências locais `figma-145-5677`, `figma-145-6995`, `figma-212-10832` e
`figma-276-10812` foram abertas para comparação adicional com o MCP.

## Resultado e correção

A estrutura principal permanece reconhecível: sidebar azul-marinho, superfícies
claras, Inter, cards arredondados, botões azuis e hierarquia de títulos, etapas
e tabelas. Não foi identificado novo problema significativo de alinhamento nos
formulários de operação/proposta em 1440 e 768 px.

Nos três filtros, os seletores de cadastros estavam sem intervalo vertical entre
campos. Em oportunidades, o rodapé também ficava parcialmente cortado na área
visível de 1440 × 900. `FilterDrawer.tsx` e `quotation.css` foram ajustados para:

- manter intervalo de 16 px entre seletores;
- limitar a rolagem à região dos campos;
- manter título, fechamento, Limpar e Aplicar filtros disponíveis enquanto os
  campos rolam, preservando cores, largura e bordas do drawer.

O teste específico `tests/quotation-filters.spec.ts` passou: **3 testes**,
abrangendo os três filtros em **1440 × 900, 768 × 900 e 390 × 700**. Verifica
botões integralmente visíveis antes/depois da rolagem, acesso ao último campo,
limpeza e aplicação. ESLint dos arquivos TypeScript alterados passou.

As nove novas capturas estão em [`visual-review/`](visual-review/), mostrando o
drawer após rolar até o último campo. Foram inspecionadas individualmente as
capturas de demandas em 1440/390, oportunidades em 1440/390 e propostas em
768 px; as demais são evidências automatizadas do teste.

Também foi corrigida a exibição de quantidades em `ProposalForm.tsx` e
`DemandWizard.tsx`: a string decimal da API `96.000` era mostrada literalmente,
podendo ser interpretada como 96 mil em português. O helper `quantity` mantém
o padrão `pt-BR` já utilizado nas listas: `96.000` → `96` e `1234.567` →
`1.234,567`. Aplica-se ao volume do Bid/oportunidade e à capacidade na revisão
da proposta; inputs, valores enviados e unidades permanecem preservados.

O teste específico `tests/quotation-volume.spec.ts` passou: **2 testes**,
cobrindo os dois resumos e verificando que a capacidade decimal original segue
intacta no POST da proposta. As quatro capturas adicionais são `bid-volume-*`
e `proposal-volume-*`; foram inspecionadas as duas da proposta e a do Bid com
96 t. O frame LIVE de publicação foi consultado antes dessa correção, somente
para a área do resumo. Total desta revisão: **5 testes específicos aprovados**.
ESLint dos seis arquivos TypeScript alterados também passou.

```sh
# frontend/
PLAYWRIGHT_CHANNEL=chrome npx playwright test tests/quotation-filters.spec.ts \
  --workers=1 --output=/tmp/proa-quotation-filter-tests --global-timeout=60000
PLAYWRIGHT_CHANNEL=chrome npx playwright test tests/quotation-volume.spec.ts \
  --workers=1 --output=/tmp/proa-quotation-visual-results --global-timeout=60000
npx eslint src/features/quotation/FilterDrawer.tsx \
  src/features/quotation/ProposalForm.tsx src/features/quotation/DemandWizard.tsx \
  src/features/quotation/format.ts tests/quotation-filters.spec.ts \
  tests/quotation-volume.spec.ts
```

## Adaptações intencionais

Conforme `docs/DOMAIN.md`, seção 13, e o recorte aprovado no plano:

- Empresa/filial vêm do contexto autorizado; o texto de exemplo Porto Sul e os
  usuários fictícios do Figma não são valores fixos. O menu Embarcador agrupado
  e a ação global Nova demanda pertencem à Fase 2C aprovada.
- Seletores por ID exibem código/nome. Unidade explícita, tipo de veículo e
  rota cadastrada ampliam o formulário; rota e veículo permanecem opcionais.
  A altura adicional decorre desses campos, sem eliminar a estrutura do frame.
- Filtros preservam o contexto ativo e usam cadastros, datas e intervalos
  concretos. Responsável continua correspondendo a `created_by`; alterar essa
  regra exige decisão de negócio.
- Transportadora mostra sua própria empresa, usuário, navegação e ações.
  Nova demanda e informações comerciais internas herdadas nos frames não são
  reproduzidas. O resumo da oportunidade substitui as referências preditivas
  fictícias do protótipo; a transportadora informa preço, capacidade e validade.
- Quantidades, totais de registros e estados refletem o recorte implementado.
  Comparação, seleção e contratação ainda não justificam controles funcionais
  ou estados inventados para imitar os exemplos do Figma.

## Limites da revisão inicial

- Algumas capturas antigas com `fullPage: true` em 768/1024 px repetem o
  cabeçalho na base. Isso limita a evidência; não foi atribuído ao comportamento
  real sem reprodução. As novas capturas dos filtros usam somente o viewport.
- As tabelas estreitas usam rolagem horizontal; a captura estática não comprova
  sozinha a operação por teclado de todas as colunas e ações.
- Não foram revisados integralmente comercial/publicação (somente o resumo do
  Bid), detalhes,
  propostas recebidas, catálogos, dashboards nem todos os estados de erro/vazio.
  Não houve auditoria integral de todos os SVGs do shell. Nenhum asset foi
  acrescentado ou substituído pela correção dos filtros.
- As evidências usam Auth/API simuladas. O fluxo assistido com as contas reais
  continua necessário para o aceite operacional.

## Continuação em 29/09/2026

A revisão de fechamento ampliou a comparação para os dois dashboards,
as três etapas de Nova Demanda, catálogos privados/globais e interface ADMIN.
Encontrada e corrigida a exibição literal de volume em `QuotationPanel.tsx`:
ambos os dashboards agora apresentam `96 t` para o decimal `96.000` da API.
Os testes de dashboard verificam a regressão nos dois perfis. As novas capturas
usam viewport, evitando repetição de partes fixas por fullPage/resizes.

Os testes dos filtros agora verificam também a consulta com status,
preservação de empresa/filial e remoção do status após Limpar + Aplicar.
Resultados, lista de frames MCP e limites atuais estão no
[relatório de fechamento](closure.md). O fluxo real assistido foi concluído
com SHIPPER e CARRIER. Também foram inspecionadas as capturas de `live/`:
dashboards, cadastro, demanda, Bid, oportunidade, revisão/envio da proposta e
recebimento pelo SHIPPER, com dados reais e identidade correta em cada perfil.
