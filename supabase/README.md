# Supabase — infraestrutura do PROA

## Projeto vinculado

- Nome: **PROA**.
- Organização: **PROA**, `rxihokrpzmisgpmcornx`.
- Project ref: `xydspwimpovlgeevfnfo`.
- URL: https://xydspwimpovlgeevfnfo.supabase.co
- Região efetiva: **us-east-1 (Norte da Virgínia)**.
- Status consultado: `ACTIVE_HEALTHY`.
- PostgreSQL registrado pela CLI: `17.6.1.166`.
- CLI 2.117.0 autenticada e vínculo confirmado em `.temp/project-ref` (ignorado).

O projeto foi criado pelo responsável no Dashboard, após definir a senha privadamente.
A região difere de São Paulo, inicialmente sugerida. O projeto informado foi preservado;
não houve recriação, migração de região ou contratação de recursos pagos por esta execução.
O plano de cobrança não foi confirmado pela consulta disponível na CLI. Conferir **Free**
no Dashboard da organização; não foi feito upgrade, contratação ou alteração de billing.

## Configuração aplicada e verificada

`hosted-auth.toml` contém apenas os cinco campos de Auth gerenciados nesta preparação:
site URL, redirects exatos de desenvolvimento, senha mínima de oito caracteres,
letras e números e código de seis dígitos. Foram comparados via `config diff`,
aplicados com `config push` em diretório temporário isolado e conferidos novamente:
nenhuma diferença restante nos campos declarados.

- Site: `http://127.0.0.1:5173`.
- Redirects adicionais: `http://localhost:5173`,
  `http://127.0.0.1:5173/reset-password`, `http://localhost:5173/reset-password`.
- E-mail habilitado e confirmação de e-mail preservada.
- Nenhum usuário, e-mail, bucket ou tabela de negócio criado.
- Auth health/settings e endpoint de listagem de buckets Storage responderam HTTP 200
  usando somente a chave publishable. Isso não comprova autorização de futuros uploads.
- O endpoint REST raiz respondeu HTTP 401 com a chave publishable sem sessão de usuário;
  nenhum acesso de domínio foi liberado para contornar essa resposta.
- `supabase migration list --linked` concluiu, com histórico vazio. Nenhuma migração aplicada.

`config.toml` é a configuração local gerada pela CLI, com PostgreSQL 17, Auth e
Storage habilitados e seed desabilitado. A stack Docker local não foi iniciada.
Não enviar o arquivo local inteiro para o projeto remoto: seus defaults diferem
dos valores hospedados. Usar configuração mínima e revisar o diff antes de qualquer push.
O arquivo `hosted-auth.toml` não é aplicado automaticamente pela CLI: é necessário
copiá-lo como `supabase/config.toml` em um workdir isolado ao reaplicar esses campos.

## Ambientes locais

Criados/preenchidos e ignorados pelo Git, com permissão 0600:

- `frontend/.env.local`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
  e `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`.
- `backend/.env`: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e defaults do FastAPI;
  **`DATABASE_URL` permanece vazia**.

A publishable key foi obtida pela CLI e gravada somente nesses arquivos locais.
Nenhuma chave privilegiada ou senha foi exibida ou adicionada a arquivos versionados.
Os `.env.example` continuam com os campos Supabase/banco vazios.
O backend reconhece `SUPABASE_PUBLISHABLE_KEY` e mantém a opção antiga
`SUPABASE_ANON_KEY` por compatibilidade.

O responsável precisa preencher `DATABASE_URL` privadamente com a conexão exibida
em **Connect** no Dashboard, driver `postgresql+psycopg` e TLS (`sslmode=require`).
Usar conexão direta ou pooler em modo Session apropriado ao ambiente; codificar
caracteres especiais da senha na URL. Não enviar senha pelo chat ou incluí-la em
comandos que fiquem no histórico. O vínculo da CLI não substitui essa configuração
do FastAPI. A conexão SQLAlchemy com credencial da aplicação ainda não foi testada.

Reiniciar o Vite após alterar variáveis de ambiente. O frontend atual continua
com o fluxo visual/local: esta preparação não implementa sessão ou autenticação real.

## Próximas etapas

- Confirmar plano Free no Dashboard da organização.
- Preencher `DATABASE_URL` privadamente e validar a conexão FastAPI/SQLAlchemy.
- Integrar Supabase Auth às telas, tokens e autorização FastAPI na fase autorizada.
- Definir buckets privados e RLS com os limites de empresa/perfil dos módulos.
- Revisar migrações antes de aplicar; `migrations/` está reservado, sem SQL.
  As migrações Alembic existentes permanecem preservadas. Não aplicar a mesma
  alteração de schema pelas duas ferramentas.

As operações críticas de domínio continuam passando por FastAPI conforme
`docs/ARCHITECTURE.md`. Auth estabelece identidade; não concede permissões de negócio.
As decisões de domínio e arquitetura não foram alteradas.

Documentação oficial: [CLI](https://supabase.com/docs/reference/cli/introduction)
e [regiões](https://supabase.com/docs/guides/platform/regions).
