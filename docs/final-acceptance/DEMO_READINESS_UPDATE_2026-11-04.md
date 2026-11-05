# Atualização de prontidão — 04/11/2026

## Alterações locais desta rodada

- O botão principal de nova demanda no painel foi reduzido e recebeu uma ação
  visual compacta.
- Os indicadores do painel agora têm uma ação **Resumo**, que mostra a
  definição do indicador, seu valor, a empresa e a filial consultadas e um
  atalho para a tela relacionada. Clicar no número abre diretamente essa tela.
- Os resumos do chatbot reutilizam a mesma função de agregação autorizada do
  painel, mantendo os dois resultados consistentes.
- O chatbot usa consultas locais por perfil e empresa/filial. Quando autorizado,
  Groq interpreta a pergunta contra uma lista de consultas permitidas; não recebe
  linhas operacionais do banco, não gera SQL e não executa aprovações ou mudanças.
- Perguntas operacionais que não correspondem a uma consulta permitida são
  recusadas para evitar apresentar uma orientação geral como se fosse um dado
  real. Os estados de faturas enviadas, em auditoria e aprovadas para pagamento
  permanecem distintos.

## Validação executada

- Backend: 579 testes aprovados, 2 ignorados; Ruff aprovado.
- Frontend: 153 testes Playwright aprovados, incluindo fluxos de Embarcador,
  Transportadora, administração e a integração local com a API.
- O E2E do painel também confirmou CTA compacto, abertura/fechamento do resumo
  e navegação pelo valor nos dois perfis.
- TypeScript, ESLint e build Vite aprovados.
- Testes de limpeza de filtros foram ajustados para aceitar o reaproveitamento
  correto do cache React Query, validando o estado aplicado em vez de exigir
  uma nova chamada de rede.
- Capturas atualizadas para as larguras 768, 1024, 1366, 1440 e 1600 px em
  `docs/validation/final-dashboard/`.

## Estado de publicação e limites

O commit `f9447b5` foi enviado para `main`. Na verificação pública, a API do
Render respondeu `200` em `/api/v1/ready`, e o site Netlify respondeu `200`, mas
continuou servindo um bundle JavaScript anterior ao commit. O conector do Netlify
solicitou reautenticação, então o deploy do frontend ainda precisa ser confirmado
após restabelecer essa conexão. Não usar a URL pública para apresentar esta rodada
até o bundle atualizado ser servido e os logins de demonstração serem validados.

No primeiro teste real do Groq, o chatbot retornou “A IA externa não está
configurada”. Esse texto é emitido pelo backend quando `GROQ_API_KEY` não existe
no ambiente. A chave está configurada localmente; ela agora aparece em
`render.yaml` como variável secreta de configuração manual (`sync: false`), mas
precisa ser cadastrada no serviço `proa-api` do Render para habilitar o Groq.
O checkbox de consentimento volta a ficar desmarcado após cada resposta.

O Render Free continua podendo suspender a API por inatividade ou reiniciá-la;
consulte `scripts/render-presentation-warmup.sh` para aquecimento temporário no
dia da apresentação. O script reduz o risco de suspensão por inatividade,
mas não oferece garantia de disponibilidade. O chatbot executa apenas consultas
operacionais permitidas; perguntas sem correspondência são recusadas ou pedem
mais contexto, sem SQL livre. A estimativa CONAB continua mensal por rota; a previsão
operacional por viagem não está validada. A cobertura ANTT documentada foi
confirmada até 28/10/2026 e precisa de nova conferência antes de tratar o cálculo
como atual em data posterior. A avaliação pós-implementação com usuários e a
reconciliação documental de `AUD-2026-000003` continuam dependentes de evidência
externa.

Este registro não declara aceite integral nem liberação para produção.
