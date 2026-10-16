# Frota — 15/10/2026

Figma Empresa 145:7306 e Prospecção 145:7502 consultados pelo MCP, com screenshot.
Reutilização do shell, cards, tabelas, campos Material e confirmação existentes.
Dados ilustrativos de score/OTIF do protótipo não reproduzidos.

Capturas de teste automatizado com API simulada: 1600, 1366, 1024, 768,
sem overflow horizontal. Cadastro de capacidade sem placa, veículo individual,
confirmação e persistência após refresh testados.

Backend completo: 129 aprovados, 1 ignorado. Ruff aprovado.
Frontend: build/lint aprovados; suíte teve 90 aprovados e uma falha por anúncio
role=status duplicado no loading compartilhado. Corrigida a duplicação sem mudar
o teste; os dois testes de cotação passaram na repetição. Frota passou novamente.

Migration 0018 aplicada após ensaio transacional, head local/remoto iguais,
alembic check sem drift. Validação manual CARRIER pendente de login solicitado.

## Validação real — 15/10/2026

Com a conta CARRIER autenticada pelo usuário, foi criada pela interface uma
capacidade comercial Carreta, 32 t, 6 eixos, sem placa. O campo de restrições
identifica explicitamente o registro como DEMO, sem oferta comercial real.
O diálogo de confirmação salvou pela API real; após recarregar a página,
a capacidade permaneceu disponível para edição. Evidência:
`real-carrier-1600.png`. Nenhum dado empresarial foi substituído pelas
sugestões externas de CNPJ/CEP. O cadastro individual de veículo continua
validado por teste automatizado; não foi inventada uma placa real.
