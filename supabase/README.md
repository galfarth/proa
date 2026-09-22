# Supabase — infraestrutura do PROA

Projeto vinculado: **PROA - SYSTEM**, ref `onadhoczucasiejcvoui`, URL
https://onadhoczucasiejcvoui.supabase.co, região `sa-east-1` (São Paulo).
Organização PROA (`rxihokrpzmisgpmcornx`). O projeto antigo foi preservado.
Nenhuma contratação ou alteração de plano foi feita.

PostgreSQL 17.6, conexão SQLAlchemy/psycopg e Alembic validados.
Fase 1C: migration Alembic `20260921_0001` aplicada; somente `user_profiles`,
com RLS e acesso direto revogado para anon/authenticated. Tabela sem usuários
após a aplicação. JWKS remoto acessível com chave ES256.

`frontend/.env.local` e `backend/.env` contêm configuração local ignorada pelo
Git. DATABASE_URL foi preenchida privadamente pelo responsável. Não publicar
esses arquivos nem credenciais. Os exemplos permanecem sem segredos.

`config.toml` prepara a stack local; não deve ser enviado integralmente ao
projeto hospedado. `hosted-auth.toml` registra a configuração desejada anterior:
revisar diferenças antes de reaplicá-la ao novo projeto. Esta fase não alterou
configuração remota de Auth, buckets ou políticas de Storage.

As migrações do aplicativo são geridas exclusivamente por Alembic em
`backend/alembic/versions/`; o histórico da CLI Supabase é independente.
Não aplicar a mesma alteração pelas duas ferramentas.

[Autenticação, operação e criação manual dos usuários de teste](../docs/AUTH.md).
Storage, permissões por empresa e demais modelos ficam para fases posteriores.
As operações críticas continuam passando pela API FastAPI.
