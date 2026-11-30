# Hospedagem PROA: Netlify + Render

Destino definido em 30/10/2026: frontend em `https://proalogistic.netlify.app`
e backend FastAPI em serviço próprio na conta Render do responsável.
API publicada: `https://proa-api-8i3c.onrender.com`, serviço Render
`srv-dbik2ovlk1mc73eulukg`, plano gratuito. Frontend e API estão publicados;
o banco existente está conectado. Somente `DATABASE_URL` foi transferida do
backend local para a variável privada da Render, após autorização explícita.

## Repositório

Ambos os serviços usam `https://github.com/galfarth/proa`, branch `main`.
O projeto Netlify foi criado apontando para `galfarth/sistema-carregamentos`.
O vínculo foi corrigido via API para `galfarth/proa`, branch `main`, em 30/10/2026.
O repositório do outro sistema não foi alterado.

## Backend

O Blueprint `render.yaml` usa o Dockerfile existente, contexto `backend`,
Python 3.12 e plano `free`. O processo escuta em `0.0.0.0:$PORT`.
Não cria banco, disco ou recurso pago; não executa migração, seed ou treinamento.
O banco existente é configurado por variável privada no serviço.

Configuração do backend, sem registrar valores privados no repositório:

- `DATABASE_URL`: conexão PostgreSQL existente configurada e verificada.
- `SUPABASE_URL`: mesmo projeto de autenticação do frontend, configurado.
- Para a administração de convites de acesso, configurar também
  `SUPABASE_SECRET_KEY` (ou a alternativa legada `SUPABASE_SERVICE_ROLE_KEY`).
  Sem essa chave, o envio administrativo de convites continuará indisponível.
- Integrações opcionais, como IA e IMAP, exigem suas próprias configurações;
  não são ativadas nem recebem credenciais automaticamente.

O Blueprint já configura `APP_ENV=production`, a origem CORS exata do Netlify e
o retorno de convites em `/first-access`. No Supabase Auth, autorizar também
essa URL e os retornos de recuperação definidos no frontend. As URLs de retorno
nunca substituem autorização de perfil/empresa no backend.

O endpoint `/api/v1/health` comprova somente que o processo está vivo.
O health check de implantação `/api/v1/ready` faz `SELECT 1` e verifica a
integridade do modelo mensal persistido. Responde 503 se alguma dependência
não estiver pronta, sem expor detalhes da conexão ou consultar dados de negócio.
Após o deploy, validar autenticação, acesso autorizado ao banco, isolamento,
estimativa CONAB e cálculo ANTT pela URL publicada. Não declarar o serviço
funcional apenas porque o health check respondeu.

Dados públicos e artefato mensal já versionados em `app/ml/bundled` seguem na
imagem. O Docker exclui `.env`, dados privados, artefatos locais e ambientes
virtuais. Arquivos adicionados manualmente ao filesystem do serviço não são
armazenamento permanente; dados operacionais continuam no PostgreSQL existente.

O plano gratuito mantém a URL, mas pode suspender a execução após inatividade
e demorar a reiniciar. Está sujeito às cotas da conta e não oferece garantia de
disponibilidade contínua. Não promover para plano pago automaticamente.

## Frontend

O arquivo `netlify.toml` já define:

- Base: `frontend`.
- Publicação: `dist`, relativa à base.
- Build: `node scripts/check-deploy-config.mjs && npm run build`.
- Node 24 e fallback de rotas para `index.html`.

Configurado no ambiente de build de produção do Netlify:

- `VITE_API_BASE_URL`: `https://proa-api-8i3c.onrender.com/api/v1`.
- `VITE_SUPABASE_URL`: o mesmo projeto de Auth do backend.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: somente chave publicável/anon.

Chaves administrativas e conexão do banco pertencem somente ao backend.
O build recusa API local, valores ausentes e chave administrativa no frontend.
Não contornar essa validação com uma URL fictícia para obter um deploy verde.

## Verificação antes de considerar publicado

1. Confirmar o vínculo Git correto e o commit de cada serviço.
2. Conferir logs de build sem imprimir variáveis privadas.
3. Verificar health, CORS, login e permissões por HTTP.
4. Testar a interface publicada, incluindo atualização direta de uma rota React.
5. Conferir estimativa real CONAB e simulação futura ANTT, preservando limitações.
6. Registrar URLs e resultados, distinguindo preparação local de deploy aprovado.

Referências: [Blueprint](https://render.com/docs/blueprint-spec),
[monorepo](https://render.com/docs/monorepo-support),
[limites gratuitos](https://render.com/docs/free).

## Validação da publicação em 30/10/2026

Estrutura do Blueprint aceita pelo JSON Schema oficial Render (AJV draft 2020).
O validador alertou sobre formato URI em campo de manutenção não utilizado.
Smoke em configuração de produção: health 200; preflight da origem Netlify 200;
origem não autorizada 400; consulta de mercado anônima 401. O artefato mensal
versionado carregou com verificação de integridade. Docker não está disponível
neste computador, portanto a imagem não foi construída/testada aqui.

O projeto Netlify tem ID `3a7449c3-c4a2-4b90-a0e5-8524f2002f4f`. As três variáveis
públicas de produção foram verificadas, os builds automáticos foram reativados
e o deploy `6ae544af8ae1876054f0c0f6` foi publicado com sucesso a partir do commit
`93fc5e929293c0bf7e7a29bf9f66f54f8443c304`. A publicação ocorreu às
01:30:48 UTC de 31/10, ainda 30/10 no fuso de Brasília.

A imagem Docker foi construída na Render. O deploy
`dep-dbik857lk1mc73ev59tg`, do mesmo commit, está ativo. O health check real do
serviço usa `/api/v1/ready`. Nenhuma outra credencial privada foi transferida;
nenhuma migração, treinamento no banco hospedado ou alteração financeira foi
executada durante a publicação.

Verificação externa: health 200; prontidão 200 (conexão ao banco e integridade do
modelo mensal); endpoint de mercado sem sessão 401; CORS da origem Netlify 200
e origem diferente 400. Foram aprovados 37 testes de health, autenticação e
modelo; Ruff e build local com as variáveis reais de produção também passaram.
O build remoto do Netlify terminou com sucesso.

A tela publicada de login carregou sem erros de console em 1440 e 390 pixels,
sem rolagem horizontal. Acesso direto a uma rota protegida redirecionou ao login
sem sessão. As rotas React também responderam corretamente pelo servidor.
Não foram solicitadas nem usadas credenciais de usuários; portanto os fluxos
autenticados de negócio ainda precisam ser validados na URL pública com a conta
do responsável. Recuperação de senha e convites também não foram exercitados
neste smoke; confirmar suas URLs permitidas no Supabase antes de usá-los.

Evidências: `validation/hosting-20261030/netlify-setup.json` (removido; disponível no histórico do Git),
`published-browser-smoke.json` e capturas `published-login-*.png` no mesmo
diretório. `render-check.json` preserva a preparação local anterior à publicação.

A hospedagem não altera os limites científicos: a funcionalidade CONAB estima
preços pesquisados por rota e competência dentro da cobertura disponível;
não comprova previsão operacional de viagens realizadas. A divergência fiscal
do registro de demonstração continua bloqueada até haver XML original e
associação documental verificável ao contrato.
