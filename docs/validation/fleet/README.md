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
