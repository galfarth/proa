# Banco e migrations

PostgreSQL/Supabase de desenvolvimento. Revisão final `20261028_0030`; Alembic não detectou drift. Nenhuma alteração de produção.

- `20261023_0028`: dimensão/capacidade volumétrica, densidade e contatos operacionais, já presente no banco no início.
- `20261023_0029`: comprimento de classificação do destinatário, já presente no banco no início.
- `20261028_0030`: aplicada nesta rodada; RLS e revogação dos papéis de cliente em `alembic_version`, `business_partners`, `partner_addresses`, `product_packagings`, `recipients`, `warehouse_suppliers`, `warehouses`.

Antes da correção essas sete tabelas tinham privilégio direto de leitura. Depois, todas as 45 tabelas públicas têm RLS e não permitem SELECT a anon/authenticated; regressão também verifica ausência de INSERT/UPDATE/DELETE. A API usa a conexão backend e mantém escopo autenticado por empresa. Nenhuma política permissiva foi criada.

A migration só altera privilégios, sem excluir dados; downgrade mantém a proteção deliberadamente. Aplicação pode voltar sem reabrir acesso direto. Evidências antes/depois em `database-security*.json`. Não houve alteração destrutiva de dados nem necessidade de restaurar produção.

Teste remoto usa apenas empresas fictícias, transação externa com rollback, constraints reais, fluxo comercial/financeiro e revisão Alembic. Segundo teste verifica privilégios de todas as tabelas. Nenhuma senha/URL de conexão aparece no relatório.

ANTT: importação controlada alterou apenas revisão datada/evidência; coeficientes permanecem imutáveis. Snapshot anterior da revisão guardado em arquivo local ignorado. Auditoria histórica original não alterada.

Não foi executada instalação integral em banco PostgreSQL vazio: não há servidor descartável local nesta sessão. `alembic check`, upgrade real incremental e testes transacionais não devem ser descritos como replay completo de todas as migrations. Esse teste permanece obrigatório antes de declarar instalação independente validada.

Também foram executadas 14 requisições reais ao REST direto do Supabase (sete tabelas × anônimo/autenticado, limite zero, sem leitura de registros). Todas foram recusadas com 401/403; ver `evidence/direct-rest-access.json`.
