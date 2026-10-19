# Convites de contas — 17/10/2026

Implementado: ADMIN cria convite SHIPPER/CARRIER com empresa e filial autorizadas;
Supabase Auth envia o link, destinatário define senha e aceita. O backend vincula o
subject autenticado ao ID retornado pelo provedor, nunca a metadados editáveis.
Somente na aceitação são criados perfil e membership em uma transação. Contas
existentes não são reatribuídas. Revogação, expiração em 24h, falhas e aceitação
preservam registro e activity logs. A validade do link do Supabase pode ser menor.

A tela LIVE de primeiro acesso continha CPF e código demonstrativo. Esses campos
não comprovam identidade e foram substituídos por senha/confirmação e link Auth;
layout, assets locais e componentes foram preservados. Não há ativação simulada.

## Ativação do envio real

1. No `backend/.env`, configurar `SUPABASE_SERVICE_ROLE_KEY` (somente servidor).
2. Configurar `INVITATION_REDIRECT_URL=http://127.0.0.1:5173/first-access` e cadastrar
   essa URL no Supabase Auth → URL Configuration → Redirect URLs.
3. Em Supabase Auth → Email Templates, manter o link de convite `ConfirmationURL`,
   que verifica o e-mail e redireciona com sessão. PKCE não é usado para convites.
4. Verificar SMTP e remetente no painel. O SMTP padrão restringe destinatários e
   possui limites baixos; para outros destinatários é necessário SMTP configurado.
   Não foi contratado serviço, habilitada cobrança nem alterado plano.
5. Reiniciar backend, entrar como ADMIN, escolher empresa/filial e enviar convite.
6. Abrir o e-mail em outro navegador, definir senha, aceitar, entrar e conferir
   acesso restrito à empresa/filial. Registrar entrega e aceitação reais antes de
   considerar o módulo integralmente validado.

Fonte: https://supabase.com/docs/reference/python/auth-admin-inviteuserbyemail e
https://supabase.com/docs/guides/auth/auth-smtp (consultadas em 17/10/2026).

Timeout/falha não ativa perfil. Um registro PENDING após interrupção do processo
precisa ser revogado antes de nova tentativa; conferir primeiro o Auth, pois o
provedor pode ter enviado o e-mail antes da interrupção. Revogar impede acesso
PROA, sem apagar a identidade Auth ou o histórico. Contas Auth preexistentes sem
perfil exigem análise administrativa; o sistema não as apropria automaticamente.

## Evidências executadas

- Backend: 164 passaram, 1 PostgreSQL opt-in não executado nessa suíte.
- Convites: 8 testes de autorização, escopo, identidade, duplicidade, expiração,
  revogação, falha e aceitação idempotente.
- Frontend: 11 testes de autenticação/convites passaram (API interceptada).
- Build, lint e Ruff passaram; build final repetido após a última mudança.
- Migration 0020 revisada; upgrade/downgrade testados em transação PostgreSQL com
  rollback; aplicada ao ambiente de desenvolvimento; Alembic check sem drift.
- PostgreSQL: fluxo transacional operacional existente passou (1 teste); head local/remoto 20261017_0020.
- Figma LIVE 145:7658 e 145:5465: contexto e screenshot consultados.
- Capturas nesta pasta usam fixtures claramente identificadas, não envio real.
  Responsividade verificada em 1600/1366/1024/768.

**Pendente:** chave administrativa ausente; entrega e aceitação de e-mail reais
não executadas. O módulo NÃO é considerado concluído ponta a ponta.

## Revisão complementar — 19/10/2026: chaves modernas e homologação

Variáveis locais necessárias:

| Variável | Uso |
|---|---|
| `SUPABASE_URL` | URL HTTPS do projeto Supabase existente |
| `SUPABASE_SECRET_KEY` | Chave administrativa moderna `sb_secret_...`, somente backend; preferida |
| `SUPABASE_SERVICE_ROLE_KEY` | Alternativa legada `service_role`; aceita também secret para compatibilidade com configuração anterior |
| `INVITATION_REDIRECT_URL` | `http://127.0.0.1:5173/first-access` no ambiente local |
| `DATABASE_URL` | PostgreSQL existente para convite, perfil, membership e histórico |

Não é necessário configurar ambas as chaves administrativas. Se ambas existirem,
`SUPABASE_SECRET_KEY` tem precedência. A chave opaca segue somente em `apikey`;
JWT legado segue em `apikey` e Bearer. Frontend permanece com a chave pública
já configurada, nunca uma chave administrativa. Configuração do estado da
integração agora reconhece ambas as opções.

### Configuração segura no Mac

1. Abra `backend/.env` no editor local (por exemplo, `open -e backend/.env`, a partir da raiz).
2. No painel do projeto Supabase → Settings → API Keys, copie a chave secret para
   `SUPABASE_SECRET_KEY` **diretamente no editor**, ou configure a chave legada na
   variável alternativa. Não usar chat, terminal com `echo`, screenshot ou prefixo `VITE_`.
3. Salve e reinicie o processo FastAPI para invalidar o cache de configuração.
   `.env` permanece ignorado pelo Git; nunca use `git add -f` nesse arquivo.
4. Em Auth → URL Configuration, confira Site URL do ambiente e autorize o callback
   acima. O link enviado contém `?invitation_id=<UUID>`: confirme que a allowlist
   aceita esse callback com query, sem redirecionar para a página inicial. Não
   autorize domínios arbitrários nem altere URLs de produção para realizar teste local.
5. Em Auth → Email Templates → Invite user, mantenha `{{ .ConfirmationURL }}` como
   destino do botão. Não substituir por um link direto ao frontend que ignore a
   verificação Auth. Não registrar a URL real recebida.
6. Em Auth → SMTP, conferir habilitação, host/porta, usuário, senha privada, remetente
   e domínio verificado. SMTP padrão tem restrições de destinatários e limites;
   verificar se a caixa de teste é permitida. Não contratar serviço ou habilitar
   cobrança automaticamente.
7. Conferir expiração do link no painel Auth. PROA impõe 24h ao convite; a validade
   efetiva é o menor prazo entre o link Auth e o convite. O prazo remoto não foi
   presumido nem alterado.

A configuração remota de SMTP/template/allowlist/expiração não está exposta pelas
ferramentas disponíveis nesta sessão e não foi verificada no painel. A ausência de
chave local não prova ausência de SMTP remoto. Acesso administrativo ao painel ou
confirmação dessas configurações pelo proprietário continua necessário.

### Resultado executado e roteiro real restante

- 32 testes backend direcionados passaram: convites, transporte de chaves, erros
  de provedor, administração, adaptador CONAB e diagnóstico. Ruff aprovado.
- Testes de convites existentes cobrem expirado, revogado, repetido, e-mail
  existente, perfil/empresa/filial inválidos, tentativa por perfil sem acesso,
  identidade errada, aceitação idempotente e isolamento da membership.
- Testes novos verificam secret/legada, precedência, ausência de Bearer para
  secret e mensagens sanitizadas para 401/422/429/500. HTTP é mockado; nenhuma
  dessas respostas representa uma chamada real ao Supabase.
- Verificação local: ambas as variáveis administrativas ausentes. Envio real não
  tentado; recebimento, abertura, senha, aceite e primeiro login não comprovados.

Após configurar: ADMIN envia apenas à caixa já autorizada `gabrielalfarth@gmail.com`;
registrar ID/status/data do convite, confirmação de recebimento sem URL, aceite,
ID do perfil/membership e primeiro login. Conferir bloqueio de outra empresa.
Não reatribuir conta existente. Para repetido/expirado usar casos de teste separados:
repetição deve ser negada; expirado não cria membership. Não alterar relógio ou
expiração de registros reais para forçar o teste. Os casos automatizados já
cobrem essas transições, mas não substituem a prova de entrega/aceite real.

Fontes oficiais consultadas:
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/changelog/cbc-tls-ciphers-deprecated (mudança futura de TLS;
  nenhuma desativação de verificação TLS foi realizada).

Frontend incremental: `npm run test:e2e -- tests/invitations.spec.ts --reporter=line`: **2 passed (2.6s)**, com API interceptada, não entrega de e-mail real.

### Execução real posterior — 19/10/2026

Credencial administrativa configurada privadamente; consulta Auth administrativa
retornou HTTP 200. A pedido explícito do proprietário, foi criada uma conta ADMIN
de desenvolvimento separada, com identificador técnico `admin@proa.invalid`, sem
caixa postal e sem envio de e-mail. Não houve promoção de contas existentes.
Perfil `ff86a19a-293d-4df6-982b-346ee71ad642`; evento
`DEVELOPMENT_ADMIN_BOOTSTRAPPED` registrado. Senha aleatória entregue somente em
arquivo privado fora do repositório, permissão 0600. Recuperação por e-mail não
se aplica a essa conta. Auth confirmou login por senha e API confirmou `/auth/me`
ADMIN e `/admin/invitations`, ambos HTTP 200. Backend local precisou ser reiniciado
após timeout; verificações posteriores passaram.

Convite real enviado pela API autenticada como ADMIN à caixa de teste já
autorizada, para CARRIER da empresa/filial de desenvolvimento existentes:
`88c0928f-8432-4c97-b0fd-a208484f1034`, HTTP 201, `SENT`, expira em
20/10/2026 21:44:06 UTC. Emissão confirmada pelo provedor, **entrega na caixa,
abertura, aceitação e primeiro login ainda aguardam confirmação**. Nenhum token,
senha ou link de autenticação consta nas evidências. O teste real deixa de estar
bloqueado por credencial; passa a aguardar ação do destinatário.


### Convite real concluído — 19/10/2026, 21:46 UTC

**APROVADO:** convite `88c0928f-8432-4c97-b0fd-a208484f1034` aceito às
21:46:30 UTC; login posterior registrado pelo Supabase às 21:46:47 UTC.
Destinatário confirmou acesso. E-mail confirmado, perfil CARRIER ativo, exatamente
um membership ativo na empresa e filial indicadas no convite, um evento de
aceitação registrado. Evidência sanitizada: `real-acceptance-20261019.json`.

Emissão e aceitação ocorreram via fluxo real. Recebimento/abertura são corroborados
pela confirmação do destinatário e conclusão do fluxo; não há screenshot do
e-mail nem do link. Navegador automatizado estava sem abas nesta conferência,
portanto não se alega inspeção visual da sessão final. Casos negativos de
expiração, repetição e acesso indevido permanecem comprovados pelos testes
automatizados anteriores, não por expiração forçada de convite real.

A pendência de credencial/entrega/aceite/primeiro login está encerrada. Isso não
altera a ausência de autorização de deploy ou de promoção do modelo.
