# PROA Visual 2 — 08/10/2026

## Escopo e referências

Camada de apresentação sobre os fluxos existentes. Navy/azul/cyan, Inter e assets
PROA preservados; nenhum asset, marca ou componente goFlux foi utilizado.
Figma MCP consultado novamente: Dashboard SHIPPER 145:5541, CARRIER 145:6783 e
Demandas 145:5599 (contexto, imagens, assets e componentes). Demais módulos
mantêm a estrutura LIVE já consultada e registrada nas validações anteriores.
Hierarquia e densidade foram melhoradas conforme autorização explícita.

## Auditoria dos componentes e implementação

- `styles/tokens.css`: cores semânticas, superfícies, bordas, radius e sombra.
- `styles/visual-2.css`: apresentação compartilhada do shell, tabelas, cards,
  filtros, paginação, drawer, dialogs, combobox e resumos; escopo operacional.
- Sidebar: Visão geral, Operação, Financeiro, Cadastros e Inteligência no SHIPPER;
  Visão geral, Comercial, Operação e Financeiro no CARRIER. Itens sem rota
  implementada foram retirados, inclusive grupos vazios. CTA SHIPPER, scroll
  interno, empresa no rodapé, ativo cyan, submenus e popover recolhido com ESC.
- Topbar mantém organização/filial, identidade real, busca e notificações.
  Não inventa notificações, central de ajuda ou permissões inexistentes.
- `PageHeader`, adaptado pelo Heading operacional e pelos cadastros: breadcrumb,
  título, descrição e ações. Os campos continuam Material outlined.
- `ActiveFilters`: remoção individual e limpeza, preservando a busca; usado
  nas listagens de cotação, contratos, CT-es, faturas, auditorias e pendências.
- `Badge`: semântica reutilizável e adaptadores CSS para badges existentes.
- `ResourceState`: skeleton com reduced-motion, estados vazios e recuperação.
- ActionReviewDialog preserva confirmação, foco, dupla submissão e dirty guards;
  ícone e hierarquia visual acrescentados, sem mudar a decisão.
- XML: área de arrastar/selecionar arquivos sobre o importador existente;
  mesmos limites, validações, associação e confirmação.

## Dashboard e dados

Removidos indicadores/prioridades demonstrativos da tela. Consultas existentes
trazem totais atuais de operações, contratos, documentos, cobranças e pendências.
CARRIER consulta somente seu contexto. Falha exibe indisponibilidade, não zero.
A distribuição por status usa os counts reais da API, sem cálculo financeiro.
Período controla a lista recente, não os indicadores de estoque atual.
Não há agregado disponível de propostas recebidas por SHIPPER: esse indicador
não foi fabricado nem calculado sobre uma página parcial.

Gráfico simples por barras CSS, legível como lista de valores. Nenhuma biblioteca
foi instalada; não há custo de ECharts em páginas sem gráficos. Backend e migrations
não foram alterados. A interface continua exigindo a autorização da API.

## Evidências e limites

`visual-2.spec.ts` cobre 15 telas dos dois perfis nas larguras 1600, 1366, 1024 e
768, verifica overflow e erros de execução, e captura 1600 em PNG nesta pasta.
Cenários controlados, sem segredos ou dados de contas reais. Essas imagens
validam apresentação e integração do frontend, não substituem aceite real.

Telas: dashboards dos dois perfis, Demandas, Propostas, Contratos, CT-es/Documentos,
Faturas/Faturamento, Auditoria, Pendências e Produtos. Inteligência e Administração
herdam os componentes e permanecem cobertas pelos testes próprios existentes.

Não foram criados estados fiscais nem indicadores sem fonte. Administração,
Empresa CARRIER, Prospecção e Chatbot ainda sem entrega funcional não aparecem
como links disponíveis. O modelo preditivo e a tabela ANTT continuam dependendo
dos insumos registrados em DELIVERY_STATUS.md.

## Checks finais

85 testes frontend aprovados na suíte completa. Três cenários de Visual 2
revalidados após estabilizar as capturas. Build/TypeScript e lint aprovados.
Sem alterações backend ou migrations. Bundle principal: 584,79 kB (166,61 kB gzip);
o aviso pré-existente acima de 500 kB permanece. Nenhuma dependência adicionada.
