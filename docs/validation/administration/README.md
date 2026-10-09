# Empresa e Administração — 09/10/2026

Referências LIVE consultadas via MCP: Empresa 145:7306; Usuários 145:7658,
145:7780; empresas 145:8007; permissões 145:7877; configuração 145:8129;
integrações 145:8219; logs 145:8311; ajuda 145:8439; perfil 145:8537;
notificações 145:8578; troca de perfil 146:10513.

Layout reutiliza Sidebar/Topbar, campos Material, cards e diálogos existentes.
Conteúdo segue autorização real: nenhuma integração fictícia conectada,
perfil Auditor ou troca livre de perfil foi adicionada por constar do protótipo.

Company 1600/1366/1024/768: sem overflow, confirmação, save e refresh aprovados.
Admin: manutenção de vínculo não descarta edição não salva do nome.
Capturas automatizadas usam fixtures HTTP; não representam aceite real.

116 testes backend do bloco + teste de agregados = 117 aprovados; 1 remoto skip.
88 testes frontend completos aprovados. Depois da extensão do Loading,
17 testes de formulários/segurança passaram. Build/lint/Ruff aprovados.

Migration 20261008_0014: upgrade/downgrade/upgrade em transação revertida,
depois aplicada. Head remoto/local iguais e alembic check sem drift.

Limites: manutenção de contas existentes; convite/provisionamento Auth novo
não implementado. Notificações são alertas derivados de pendências/logs reais,
sem caixa de mensagens persistente. Logs abrangem ações administrativas novas.
