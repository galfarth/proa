# Fase 1B — Fluxo visual/local de autenticação

Implementado somente o fluxo local. Sem Supabase Auth, API de autenticação,
sessão, armazenamento de credenciais, usuários reais ou Dashboard.
Backend, domínio, arquitetura e mapa de frames não foram alterados.

## Referência e comparação por tela

Arquivo Figma: `3sTAHtR8M4jTfuAKDDvKXa`. Cada um dos sete frames foi consultado
individualmente via MCP: design context, screenshot, metadados, textos e assets.
Todos medem **1440 × 900**, com hero de 790 px e painel de 650 px. O Login
aprovado continua usando seu frame de **1600 × 871**, sem unificar esses layouts.

Em cada pasta: `figma.png`, `implementation.png`, `responsive-768.png` e
`responsive-390.png`. Capturas menores mostram a página inteira, com rolagem vertical.

| Tela / frame | Rota | Comparação, correção e resultado |
| --- | --- | --- |
| Recuperar acesso `145:5347` | `/forgot-password` | [Figma](forgot-password/figma.png) / [implementação](forgot-password/implementation.png). Foto, card, heading, campo e botão alinhados. Removido o contorno automático do título e repetida a captura sem foco no campo. Card 542 × 610 em (844,112); título y=180 e botão y=418. |
| Código `145:5375` | `/verify-code` | [Figma](verify-code/figma.png) / [implementação](verify-code/implementation.png). Seis campos de 68 × 68 com gap 12; primeiro campo com borda azul. Ajustado o estado da captura para usar o e-mail da recuperação e retirar a seleção de texto. Título y=170, campos y=287 e botão y=371. |
| Redefinir senha `145:5413` | `/reset-password` | [Figma](reset-password/figma.png) / [implementação](reset-password/implementation.png). Campos, helpers, textos e botão conferidos. Corrigido contorno do título; campos sem ícone de olho, conforme este frame. Título y=172, campos y=298/408 e botão y=494. |
| Senha atualizada `145:5441` | `/password-changed` | [Figma](password-changed/figma.png) / [implementação](password-changed/implementation.png). Painel verde 520 × 320 em (855,255), ícone original e botão y=620. Corrigidos contorno do título e benefícios do hero, que estavam 16 px abaixo. |
| Primeiro acesso `145:5465` | `/first-access` | [Figma](first-access/figma.png) / [implementação](first-access/implementation.png). Convite, CPF, helpers e botão conferidos. Mesmas correções de título e benefícios; campos y=298/408 e botão y=494. |
| Conta ativada `145:5493` | `/activation-complete` | [Figma](activation-complete/figma.png) / [implementação](activation-complete/implementation.png). Textos, ícone e painel verde conferidos. Corrigidos contorno do título e benefícios; painel em (855,255), botão y=620. |
| Carregamento `145:5517` | `/auth/loading` | [Figma](loading/figma.png) / [implementação](loading/implementation.png). Painel cinza 520 × 320 em (855,270), ícone original e nota de segurança y=675. Corrigidos contorno do título e benefícios; captura com relógio pausado para inspecionar a transição. |
| Login `145:5302` | `/login` | [Figma consultado novamente](login/figma.png) / [implementação](login/implementation.png). Capturas desktop e 390 px idênticas pixel a pixel às evidências aprovadas da Fase 1A neste ambiente. |

A primeira rodada de comparação foi feita por tela, seguida de correções compartilhadas
e nova captura. O foco programático no título foi mantido para anunciar mudanças
de rota; apenas seu contorno visual foi removido. Os controles interativos conservam
indicadores de foco. Os valores dos exemplos do Figma são preenchidos pelo script de
captura, não vêm preenchidos na aplicação.

A foto sobreposta de recuperação/código/redefinição e a faixa inferior de 29 px
existem nos frames oficiais e foram preservadas. As outras quatro telas usam a
fotografia de menor resolução e o hero editorial do respectivo frame. Essas diferenças
foram reportadas durante a execução e não alteram regras de domínio.

Diferenças restantes: rasterização de texto/SVG, interpolação de imagem/gradiente,
renderização nativa dos pontos de senha e aviso explícito de demonstração fora do card.
No código, a descrição usa o e-mail informado; acesso direto usa “seu e-mail”.
Erros e foco são estados funcionais adicionais. Não foi identificada divergência
estrutural relevante nas dimensões oficiais após a correção.

[visual-comparison.json](visual-comparison.json) registra a diferença média absoluta
por canal RGB (escala 0–255) dentro do card e a regressão das capturas do Login.
É uma medida auxiliar, não um percentual de fidelidade nem substituto da inspeção.

## Fluxos e limites locais

- Login → Esqueci minha senha → e-mail → seis dígitos → nova senha e confirmação
  → Senha atualizada → Login.
- `/first-access` → convite e CPF → Conta ativada → Login. A entrada é direta por
  rota, compatível com um futuro link de convite; não foi acrescentado um botão ao Login.
- Entrar → carregamento de 900 ms → Login com aviso de que nenhuma sessão foi iniciada.
- Transportadora mantém a ação visual e mensagem de destino indisponível.
- E-mail obrigatório com formato básico; senha de pelo menos oito caracteres,
  contendo letra e número; confirmação idêntica. Requisitos retirados do frame.
- Qualquer código de seis dígitos avança. Avanço automático, Backspace, setas,
  Home/End e colagem completa funcionam. Reenvio reinicia contador de 48 segundos
  e informa que nenhum e-mail foi enviado; o contador não impede validar o código.
- Convite obrigatório e máscara de CPF com 11 dígitos. Não há consulta de convite,
  verificação de vínculo, identidade ou dígitos verificadores nesta simulação.
- Estado em React/Outlet context, sem Redux, localStorage, sessionStorage ou cookies.
  Senha, CPF, convite e código ficam no formulário e são descartados ao sair.
- Os textos de sucesso do Figma foram preservados, acompanhados do aviso de
  demonstração: não houve salvamento de senha ou criação de conta.

## Componentes e arquivos

Reutilizados: `AuthLayout`, `AuthHero`, `AuthBrand`, `TextField`, `PasswordInput` e
`Button`. Layout e hero ganharam pontos de composição opcionais; o Login mantém
seu conteúdo padrão e seu CSS original.

Criados em `frontend/src/features/auth/`:

- `components/AuthFlowLayout.tsx`, `AuthFlowHero.tsx`, `AuthFlowRoutes.tsx`,
  `AuthStepHeader.tsx`, `CodeInput.tsx`, `AuthLoadingState.tsx`.
- `pages/ForgotPasswordPage.tsx`, `VerifyCodePage.tsx`, `ResetPasswordPage.tsx`,
  `FirstAccessPage.tsx`, `AuthResultPages.tsx`, `AuthLoadingPage.tsx`.
- `hooks/useAuthFlow.ts`, `validation.ts`, `auth-flow.css`.

Também criados: `components/feedback/StatePanel.tsx` e `.css`, cinco assets originais
em `assets/auth/flow/` e seu README de origem, `tests/auth.spec.ts`,
`playwright.config.ts`, `scripts/capture-auth.mjs` e estas evidências.

Alterados: os seis componentes reutilizados exceto `Button`; `LoginForm.tsx`,
`LoginPage.tsx`, rotas, `package.json`/lock, tsconfigs, `.gitignore` e progresso de
`docs/IMPLEMENTATION_PLAN.md`. Nova dependência apenas de desenvolvimento:
`@playwright/test@1.58.2`. Nenhuma dependência de autenticação adicionada.

## Responsividade e verificações

Nove testes automatizados passaram no Chrome headless, incluindo navegação
completa, validações, teclado/colagem, reenvio, loading, controles do Login,
ausência de chamadas de autenticação e ausência de persistência.

As oito telas foram exercitadas em **1600, 1366, 1024, 768 e 390 px**. A captura
adicional das dimensões nativas totaliza 47 combinações registradas em
[verification.json](verification.json). Sem overflow horizontal, imagens quebradas,
respostas HTTP de erro, exceções ou warnings no console da aplicação.

Acima de 900 px há duas colunas; abaixo disso, o hero fica acima do formulário.
Padding, tipografia, campos de código e painéis se adaptam, mantendo todas as ações.
Não existe frame mobile consultado neste escopo: essas adaptações seguem a base 1A.

Resultados: `npm run build`, `npm run lint`, `npm run typecheck` e
`npm run test:e2e` aprovados. Os testes também fazem parte da verificação TypeScript.
Foi corrigido um erro de tipagem na inspeção de imagens do teste, restringindo o
nó a `HTMLImageElement` antes de acessar `complete`/`naturalWidth`.

A instalação do Playwright concluiu com zero vulnerabilidades; o npm informou
script opcional de `fsevents` não aprovado. Não foi necessário habilitá-lo.
O runner também informou conflito entre `NO_COLOR` e `FORCE_COLOR` do ambiente;
esses avisos não vieram da aplicação nem impediram os testes.

Para repetir (a partir da raiz):

```sh
cd frontend
npm install
npx playwright install chromium
npm run build
npm run lint
npm run typecheck
npm run test:e2e
```

O runner inicia/reutiliza o Vite em `127.0.0.1:5173`. Para usar o Chrome instalado:
`PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`.
Para recapturar, mantenha `npm run dev -- --host 127.0.0.1` ativo e execute
`node scripts/capture-auth.mjs` (mesma variável opcional de canal).

A configuração de testes e o controle de tempo seguem a documentação oficial do
[Playwright](https://playwright.dev/docs/test-configuration) e sua
[Clock API](https://playwright.dev/docs/clock).

## Pendências para autenticação real

Supabase Auth, envio/verificação de código, troca de senha, validação de convites,
criação de contas, sessão/expiração/logout, tokens e autorização FastAPI, vínculos
por empresa/perfil e destinos de acesso. Precisam de aprovação para a próxima etapa.
Esta entrega termina na Fase 1B; Dashboard e módulos de negócio não foram iniciados.
