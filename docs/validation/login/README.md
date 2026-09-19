# Fase 1A — Validação do Login

Escopo: interface do Login e comportamento local, sem autenticação real.
Referência: [AUTH-01 — Login — LIVE, node 145:5302](https://www.figma.com/design/3sTAHtR8M4jTfuAKDDvKXa?node-id=145-5302).

## Evidências visuais

- [Screenshot do Figma em 1600 × 871](figma-reference.png).
- [Implementação em 1600 × 871](desktop-1600.png).
- [Implementação em 390 × 844, captura da página completa](mobile-390.png).
- [Resultado da verificação automatizada em navegador](verification.json).

A captura do Figma foi consultada novamente depois da primeira implementação.
A comparação identificou deslocamento do conteúdo do botão de transportadora
por conflito de especificidade CSS e alinhamento vertical dos placeholders.
Esses pontos foram corrigidos; também foram ajustados o texto do botão e as
larguras intermediárias. A implementação foi capturada e inspecionada novamente.

Medições da implementação na resolução oficial:

| Elemento | Figma | Implementação |
| --- | --- | --- |
| Área esquerda | 1018 × 871 | 1018 × 871 |
| Área direita | 582 × 871 | 582 × 871 |
| Card | x=1054, y=24, 516 × 822 | x=1054, y=24, 516 × 822 |
| E-mail | x=1101, y=304, 422 × 54 | x=1101, y≈304, 422 × 54 |
| Senha | x=1101, y=417, 422 × 54 | x=1101, y≈417, 422 × 54 |
| Entrar | x=1101, y=546, 422 × 54 | x=1101, y≈546, 422 × 54 |
| Transportadora | x=1101, y=662, 422 × 54 | x=1101, y≈662, 422 × 54 |

Foto, recorte, marca, headline, benefícios, curva ciano, tipografia, cores,
espaçamentos, sombra e bordas foram comparados visualmente. O overlay e o
gradiente cobrem toda a largura da fotografia; não há emenda vertical.

Permanecem diferenças pequenas de rasterização/antialiasing de texto, SVGs e
interpolação do gradiente entre Figma e Chrome. A captura não é pixel a pixel
idêntica; não foi identificada divergência estrutural relevante em 1600 × 871.

## Responsividade

- Acima de 900 px: composição em duas colunas; card limitado a 516 px e hero
  flexível. Em alturas menores, a página pode rolar para manter os controles legíveis.
- Entre 901 e 1599 px: ajustes de padding do card e alinhamento do botão secundário.
- Até 1399 px: tipografia e distribuição dos benefícios se adaptam à coluna esquerda.
- Até 900 px: fotografia, marca e benefícios ficam acima do formulário.
- Até 540 px: benefícios em duas colunas, card com padding menor e inputs de 16 px.
- Nenhum breakpoint remove toda a identidade visual do hero.

Larguras verificadas: 320, 390, 540, 768, 900, 901, 1024, 1366, 1440, 1600 e 1920 px.
Sem rolagem horizontal nem assets quebrados. As adaptações menores são decisões
responsivas desta implementação; não existe um frame mobile consultado neste escopo.

## Verificações funcionais e técnicas

Executadas com Playwright e Google Chrome headless, incluindo inspeção visual:

- `/` redireciona para `/login`; carregamento direto da página funciona.
- Labels, campos obrigatórios e validação nativa do formato do e-mail funcionam.
- Mostrar/ocultar senha preserva o valor e atualiza o nome acessível do botão.
- Checkbox pode ser marcado e desmarcado.
- Foco inicial por Tab no e-mail, com indicador visível; botões e checkbox nativos.
- Hover altera o estado visual do botão.
- As três ações apresentam mensagens locais em uma região `role="status"`.
- Nenhuma requisição de autenticação/API nem gravação de credenciais em storage.
- Nenhum erro ou warning relevante no console durante as verificações.
- `npm run build`, `npm run lint` e `npm run typecheck`: aprovados.

## Pendências intencionais

Autenticação Supabase/FastAPI, persistência de sessão/lembrar acesso, recuperação,
código de validação, redefinição, Dashboard e destinos por perfil não foram
implementados. Os handlers de ações estão isolados em `LoginPage` para integração
posterior. O aviso local não representa uma autenticação bem-sucedida.

O frame de movimento não foi necessário: a tela permanece estática. O backend,
as decisões de domínio, a arquitetura e o mapa do Figma não foram alterados.
