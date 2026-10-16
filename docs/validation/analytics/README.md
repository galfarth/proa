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
