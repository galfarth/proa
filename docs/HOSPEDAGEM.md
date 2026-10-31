# Hospedagem PROA: Netlify + Render

Destino definido em 30/10/2026: frontend em `https://proalogistic.netlify.app`
e backend FastAPI em serviço próprio na conta Render do responsável.
API criada: `https://proa-api-8i3c.onrender.com`, serviço Render
`srv-dbik2ovlk1mc73eulukg`, plano gratuito. O processo está no ar, mas a conexão
com o banco ainda depende da configuração privada de `DATABASE_URL`.

## Repositório

Ambos os serviços devem usar `https://github.com/galfarth/proa`, branch `main`.
O projeto Netlify foi criado apontando para `galfarth/sistema-carregamentos`.
O vínculo foi corrigido via API para `galfarth/proa`, branch `main`, em 30/10/2026.
O repositório do outro sistema não foi alterado.

## Backend

O Blueprint `render.yaml` usa o Dockerfile existente, contexto `backend`,
Python 3.12 e plano `free`. O processo escuta em `0.0.0.0:$PORT`.
Não cria banco, disco ou recurso pago; não executa migração, seed ou treinamento.
O banco existente é configurado por variável privada no serviço.

Preencher no painel seguro da Render, sem enviar valores pela conversa:

- `DATABASE_URL`: conexão PostgreSQL existente, com SSL e driver psycopg.
- `SUPABASE_URL`: URL do mesmo projeto de autenticação usado pelo frontend.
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

Configurar no ambiente de build do Netlify:

- `VITE_API_BASE_URL`: URL HTTPS real da API criada, com `/api/v1` ao final.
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

## Validação local em 30/10/2026

Estrutura do Blueprint aceita pelo JSON Schema oficial Render (AJV draft 2020).
O validador alertou sobre formato URI em campo de manutenção não utilizado.
Smoke em configuração de produção: health 200; preflight da origem Netlify 200;
origem não autorizada 400; consulta de mercado anônima 401. O artefato mensal
versionado carregou com verificação de integridade. Docker não está disponível
neste computador, portanto a imagem não foi construída/testada aqui.

O projeto Netlify tem ID `3a7449c3-c4a2-4b90-a0e5-8524f2002f4f`; o selo de deploy
não autoriza acesso à conta nem comprova que o repositório é o PROA. A conta Netlify foi autorizada pela CLI, o vínculo Git foi corrigido e as
variáveis públicas de Auth foram configuradas no contexto production. Os builds
automáticos estão temporariamente pausados até existir a URL HTTPS da API;
serão reativados antes do build de publicação. `VITE_API_BASE_URL` não foi
preenchida com um destino fictício.

A conta Render foi autorizada pela CLI e o acesso GitHub ao PROA foi liberado.
O serviço gratuito foi criado a partir de `galfarth/proa`, sem modificar o
serviço existente `sistema-carregamentos`. A imagem Docker foi construída na
Render. O commit `2094d5c` está implantado e acrescenta a verificação de prontidão.
A conexão do banco aguarda a escolha do responsável: transferência autorizada
somente de `DATABASE_URL` local ou preenchimento direto no painel privado.
Nenhuma credencial do banco foi transferida até esta etapa.

Verificação externa: health 200; endpoint de mercado sem sessão 401; CORS da
origem Netlify 200 e origem diferente 400. Prontidão `/api/v1/ready` responde 503
antes de configurar o banco, com mensagem genérica sem valores privados. Foram
aprovados 37 testes de health, autenticação e modelo. O build local do frontend,
com as três variáveis de produção do Netlify, também passou. Ainda não houve
publicação completa do frontend nem teste autenticado pela URL pública.
O health check do serviço deve ser alterado de `/api/v1/health` para `/api/v1/ready` quando a
conexão privada estiver configurada e a resposta de prontidão for 200.
 Evidência local em
`validation/hosting-20261030/render-check.json`.
