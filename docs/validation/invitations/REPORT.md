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
