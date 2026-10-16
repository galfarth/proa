# Validação do painel analítico — 15/10/2026

Consulta real com a conta Transportadora, API FastAPI e PostgreSQL/Supabase.
O painel retornou contratos, propostas e faturas da empresa/filial ativa,
incluindo FAT-2026-000002 aprovada para pagamento por R$ 51.840,00.
Capturas em 1600, 1366, 1024 e 768 px; largura do documento não excedeu a tela.
A revisão identificou contratos vencidos agrupados como ativos; corrigido
para reutilizar o estado efetivo da listagem. Gráfico temporal fica oculto
quando há apenas um mês: a tabela mantém os valores exatos.

Referência visual consultada: LIVE 145:5541 e 145:6783. Identidade e componentes
PROA preservados; valores/percentuais do protótipo não foram copiados.

Backend: teste de valores ponderados, exclusão de cancelados, período anterior,
isolamento entre empresas, restrição CARRIER e arquivo Excel legível.
Frontend: teste de carregamento sob demanda, aplicação do período e link para
fatura própria. Build e lint passaram. Suíte backend: 130 passaram, 1 ignorado.
Suíte frontend inicial: 90 passaram e uma falha de sincronização no teste de
frota; corrigida aguardando o término do login, cenário repetido com sucesso.
Teste analítico adicional passou. Não equivale a E2E integral final do escopo.
Verificação Alembic: local e remoto em `20261015_0018`.

Pendências: dashboard administrativo ampliado, filtros adicionais na interface,
validação analítica real SHIPPER e métricas que dependem de base operacional
comparável. Não há alegação de BI completo nesta etapa.

Reexecução completa após correção: **92 testes frontend aprovados**.
Teste adicional de exportação comprova neutralização de fórmulas CSV/Excel.

## Resumo administrativo

Referência LIVE 145:7658 consultada com contexto e screenshot. Cards reutilizam
KpiCard do PROA. Testes backend verificam contagens e 403 para SHIPPER/CARRIER.
Os três testes frontend administrativos passaram, incluindo preservação de
alterações de usuário e responsividade. Capturas `admin-*.png` usam respostas
controladas de teste; não são evidências de uma conta ADMIN real.
Na revisão visual, corrigido estado ativo simultâneo de Configuração e Usuários
na sidebar; o contexto da topbar agora diz Administração.

Backend completo após resumo administrativo: **132 aprovados, 1 ignorado**;
Ruff passou. A navegação de Configuração permanece ativa nos seus catálogos,
mas não nas páginas de Usuários/Empresas/Logs.

## Validação real SHIPPER — 16/10/2026

Sessão autenticada pelo usuário. Painel consultado com FastAPI e Supabase reais.
Filtro `APPROVED_FOR_PAYMENT` retornou somente FAT-2026-000002, R$ 51.840,00.
A exportação Excel foi baixada pela interface e aberta com openpyxl: apenas a
fatura filtrada estava presente. Rascunhos privados CARRIER não aparecem.
Capturas `shipper-real-{1600,1366,1024,768}.png`, sem overflow horizontal.
Testes específicos de backend (2) e frontend (1), build, lint e Ruff passaram.
Nenhuma migration ou alteração de documento financeiro foi necessária.
