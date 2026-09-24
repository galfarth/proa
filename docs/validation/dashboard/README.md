# Fase 2A — Application Shell e dashboards

## Escopo

AppLayout compartilhado com Sidebar, Topbar, usuário do AuthProvider,
logout existente e navegação configurada por perfil. `/app` (SHIPPER) e
`/carrier` (CARRIER) usam o DashboardPage configurado por fixtures; `/admin`
continua na página mínima anterior. ProtectedRoute e `/auth/me` preservados.
Nenhum backend, tabela, migration ou módulo de Demandas/Bids foi alterado.

Os indicadores, listas, prioridades, alertas e insights são demonstrativos.
O nome, e-mail e perfil vêm da autenticação e API reais em execução normal.
O rodapé identifica a demonstração. Não há predição, agregação operacional ou
consulta de fretes reais nesta fase.

## Referências e comparação visual

Figma MCP consultado antes da implementação: design context, imagem, assets e
descrições dos componentes. Screenshots consultados novamente após a primeira
renderização para revisar a fidelidade.

| Perfil | Frame LIVE | Tamanho original | Evidências |
| --- | --- | --- | --- |
| Embarcador | `145:5541` | 1440 × 900 | [pasta shipper](shipper/) |
| Transportadora | `145:6783` | 1440 × 900 | [pasta carrier](carrier/) |

Em cada pasta, `figma.png` é a referência exportada pelo MCP;
`implementation-{largura}.png` é a aplicação após login automatizado com
Supabase e `/auth/me` interceptados por fixtures exclusivamente nos testes.
Essas imagens não comprovam login contra o Supabase hospedado.
Capturas `live-*.png`, quando presentes, são feitas após login manual privado
contra o Supabase e FastAPI locais, sem interceptação ou registro de tokens.

Comparação realizada: sidebar, topbar, cards, cores, bordas, listas, badges,
ícones, tipografia, espaçamento e fundos. Sidebar de 264 px e topbar de 72 px;
conteúdo com 40 px de margem no desktop; KPI de 154 px; painéis de 464 px;
Inter 400/500/600/700. Ícones SVG originais de 24 px. Os frames usam bordas
sutis e não sombras nos painéis; sombras limitadas aos novos avisos/popover.

Correções após comparação: posição vertical dos links dos painéis, espaço do
insight e altura total de 900 px na largura original. Diferenças intencionais:
identidade real, contexto do perfil em vez de empresa fictícia, indicação de
uso demonstrativo e adaptações responsivas. Não se afirma equivalência pixel
a pixel das áreas de identidade ou das larguras sem frame próprio.

## Transportadora: inconsistências corrigidas

- Topbar não mostra Gabriel Alves nem papel Embarcador; usa o perfil da API.
- Porto Sul/Filial Santos não é atribuído ao usuário: a API ainda não fornece
  vínculo de empresa/filial. O título mostra Transportadora (Embarcador no outro
  perfil), sem inventar uma associação empresarial.
- Botão visível “Ver oportunidades” preservado; ignorado o nome interno herdado
  “Nova demanda” da layer. O botão focaliza a lista de oportunidades do painel.
- Menu próprio: Visão geral, Oportunidades, Minhas propostas, Contratos,
  Documentos, Pendências e Empresa.
- Oportunidades identificadas como BID; ações de proposta, contrato e documentos.
- Insight de mercado permanece conteúdo ilustrativo, sem regra preditiva real.

Menu Embarcador: Visão geral, Demandas e Bids, Contratos, CT-es, Faturas,
Auditorias, Pendências, Transportadoras, Inteligência e Chatbot PROA.

## Interações e responsividade

- Busca local filtra as operações demonstrativas; não simula busca no backend.
- Períodos 7/30/90 dias selecionam cenários isolados em fixtures; 30 dias reproduz
  os valores do Figma. As linhas usam idade demonstrativa para o recorte.
- Prioridades e insight representam a situação atual do cenário e não mudam
  com o período dos indicadores/lista.
- Menu, “Nova demanda”, links de detalhes e notificações ainda não implementados
  mostram um aviso explícito e não criam dados nem navegam para URLs inexistentes.
- Perfil abre nome/e-mail/papel; Escape e clique externo fecham o painel.
- Sidebar recolhível no desktop. Até 1100 px, navegação por ícones e menu
  expandido sobreposto, com foco contido, Escape e devolução do foco.
- 1600/1440/1366 px: quatro KPIs e painéis lado a lado.
- 1024 px: navegação compacta e linhas reorganizadas sem cortar texto.
- 768 px: dois KPIs por linha, painéis empilhados e busca em segunda linha.
- Verificados ausência de overflow horizontal, carregamento de assets e erros
  de execução nas larguras solicitadas.

## Testes e reprodução

```sh
cd frontend
npm run build
npm run lint
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e
```

21 testes de navegador: regressão de Login, sessão/F5, `/auth/loading`, logout,
ProtectedRoute, rejeição de perfil ausente/inativo, SHIPPER/CARRIER/ADMIN,
indisponibilidade de API, fluxos visuais anteriores e dashboards. Os testes dos
dashboards verificam identidade da API, menus, ausência de conteúdo indevido,
filtros/estado vazio, avisos, perfil, teclado, sidebar e capturas responsivas.

Build inclui TypeScript strict. Backend não alterado nesta fase; pytest/Ruff
não precisaram ser repetidos. A validação com contas reais usa exclusivamente
senha digitada pelo responsável no navegador, sem solicitar senha pelo chat.

## Pendências

- Capturas e conferência com contas reais dependem dos logins privados nas
  janelas preparadas; a autenticação anterior foi informada como validada pelo
  responsável. Não confundir isso com a regressão automatizada desta entrega.
- Modelar empresas/filiais e autorização por empresa antes de exibir esse vínculo.
- Implementar os módulos autorizados em fases futuras e substituir fixtures
  por endpoints FastAPI. Não iniciar Demandas/Bids nesta entrega.
- Recuperação/ativação continuam demonstrações da Fase 1B.
