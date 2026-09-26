# Autenticação — Fase 1C

## Fluxo e segurança

O Login preserva o visual aprovado e usa `signInWithPassword`. O AuthProvider
acompanha os eventos do SDK, restaura a sessão e consulta `GET /api/v1/auth/me`
antes de liberar qualquer destino. `/auth/loading` representa essa espera.
Sem “Lembrar de mim”, a sessão fica em sessionStorage e sobrevive ao F5;
com a opção marcada, fica em localStorage e pode sobreviver ao fechamento do
navegador. O SDK renova tokens. A senha não é persistida.

O cliente HTTP centralizado envia Bearer token, limita a espera a dez segundos
e não permite URLs absolutas nem redirecionamentos que desviem a credencial.
ProtectedRoute bloqueia visitantes e direciona cada perfil ao próprio destino:
SHIPPER → `/app`, CARRIER → `/carrier`, ADMIN → `/admin`.
Na entrega 1C eram páginas mínimas de identificação e saída. A Fase 2A
substituiu `/app` e `/carrier` pelos dashboards com dados demonstrativos;
`/admin` permanece mínimo. [Validação dos dashboards](validation/dashboard/README.md).

FastAPI verifica assinatura ES256/RS256 usando JWKS do projeto configurado,
`kid`, issuer, audience `authenticated`, expiração, emissão, role e `sub` UUID.
O JWKS remoto deste projeto oferece ES256. Cache de chaves por cinco minutos,
com busca de chave desconhecida; não há fallback HS256 ou segredo compartilhado.
O perfil vem exclusivamente do banco pelo `sub`, nunca dos metadados do cliente.

Respostas: 401 para credencial ausente/inválida; 403 para perfil inexistente ou
inativo; 503 para indisponibilidade de infraestrutura. `/auth/me` usa `no-store`.
A dependência `require_profile_types` permite restringir futuras rotas na API.
Logout encerra a sessão local no SDK; tokens de acesso já emitidos continuam
sujeitos à validade criptográfica até expirar. Inatividade é consultada a cada
requisição autenticada. Recuperação e ativação permanecem demonstrações locais.

## Persistência

Migration Alembic `20260921_0001`, revisada e aplicada ao projeto
`onadhoczucasiejcvoui`. Nenhum usuário ou perfil foi inserido pela implementação.

| Campo | Definição |
| --- | --- |
| id | UUID, PK, geração automática |
| auth_user_id | UUID, UNIQUE, NOT NULL |
| email | VARCHAR(320), NOT NULL |
| display_name | VARCHAR(160), NOT NULL |
| profile_type | VARCHAR(7), CHECK SHIPPER/CARRIER/ADMIN, NOT NULL |
| is_active | BOOLEAN, padrão true, NOT NULL |
| created_at / updated_at | TIMESTAMPTZ, padrão now(), NOT NULL |

RLS habilitada e privilégios de anon/authenticated revogados. Não há política
que permita ao navegador atribuir seu próprio perfil. A API usa sua conexão
privada ao PostgreSQL. Não há trigger nem FK no schema gerenciado `auth`:
a associação é por UUID e o provisionamento abaixo seleciona um usuário real.
SQLAlchemy atualiza `updated_at`; edições manuais devem atualizar esse campo.
Somente Alembic gerencia esse schema; não duplicar migrations na CLI Supabase.

## Criar os dois usuários de teste

1. Abra o projeto `onadhoczucasiejcvoui` no Dashboard Supabase.
2. Em **Authentication → Users → Add user → Create new user**, crie o usuário
   Embarcador com um e-mail seu e senha definida privadamente. Para esta conta
   de teste, marque a confirmação automática do e-mail; alternativamente,
   conclua a confirmação enviada antes de tentar entrar.
3. Repita para Transportadora com outro e-mail. Copie o UUID de cada usuário.
   Não envie senhas ou tokens pelo chat e não os coloque em SQL ou no Git.
4. No **SQL Editor**, substitua apenas os dois UUIDs abaixo e execute:

```sql
INSERT INTO public.user_profiles (auth_user_id, email, display_name, profile_type)
SELECT id, email, 'Embarcador teste', 'SHIPPER'
FROM auth.users WHERE id = '<UUID_EMBARCADOR>'::uuid;

INSERT INTO public.user_profiles (auth_user_id, email, display_name, profile_type)
SELECT id, email, 'Transportadora teste', 'CARRIER'
FROM auth.users WHERE id = '<UUID_TRANSPORTADORA>'::uuid;
```

Cada INSERT deve afetar uma linha. Zero linhas significa UUID incorreto.
A restrição UNIQUE impede repetir o vínculo. Não definir o perfil em user_metadata.

5. Inicie a API e o frontend em terminais separados, a partir da raiz:

```sh
cd backend
source .venv/bin/activate
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```sh
cd frontend
npm run dev
```

6. Abra `http://127.0.0.1:5173/login`. Entre com Embarcador: deve abrir `/app`;
   recarregue com F5; tente `/carrier` e confirme retorno a `/app`; clique Sair.
   Entre com Transportadora e repita, esperando `/carrier`.
7. Confira senha inválida e acesso a `/app` após sair. Para testar falta de
   perfil, tente entrar antes do INSERT. Para testar inatividade, execute:

```sql
UPDATE public.user_profiles
SET is_active = false, updated_at = now()
WHERE auth_user_id = '<UUID_EMBARCADOR>'::uuid;
```

Recarregue a página: acesso bloqueado. Restaure com `is_active = true` no mesmo
UPDATE. Não é necessário criar usuários adicionais nem liberar RLS.

## Ambiente e verificação

As variáveis públicas do frontend são `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY` e `VITE_API_BASE_URL`. O backend usa
`SUPABASE_URL` e `DATABASE_URL`, mantidos nos arquivos locais ignorados.
Não há service role key no frontend. Não houve alteração das credenciais.

### Diagnóstico da conexão local

Em 25/09/2026 a consulta de perfil falhou porque o endereço direto do PostgreSQL
do projeto não estava acessível pela rede local. O login depende dessa consulta
mesmo quando o serviço Supabase Auth responde. O `backend/.env` foi ajustado para
o session pooler do mesmo projeto (porta 5432), preservando a senha existente,
e a API foi recarregada. A consulta de ambos os perfis ativos foi validada.

Se `/health` responder mas `/auth/me` falhar por infraestrutura, confira também
a conexão PostgreSQL: o endpoint de saúde não testa o banco. Use os dados de
conexão fornecidos pelo projeto; não deduza o usuário/host do pooler nem exponha
a URL com senha em logs. Depois de alterar `.env`, reinicie a API, pois a
configuração e o engine são mantidos em cache.

Verificações: build/TypeScript, ESLint, pytest, Ruff e testes Playwright.
Os testes de navegador simulam Supabase e API, cobrindo login inválido/válido,
F5, logout, proteção, três perfis, perfil ausente/inativo e API indisponível.
Os testes de API verificam JWTs assinados com chaves de teste, erros de claims,
assinatura, JWKS e autorização. SQLite é usado apenas nesses testes isolados.
A revisão aplicada, tabela vazia, RLS e JWKS foram conferidos no banco/projeto
remoto. Login ponta a ponta com as contas reais depende dos passos acima.

```sh
# frontend/
npm run build
npm run lint
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e
# backend/ (ambiente virtual ativo)
pytest -q
ruff check .
ruff format --check .
```
