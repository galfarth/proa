# Assistente — 13/10/2026

Figma MCP consultado novamente no frame 145:7607: screenshot, tokens e estrutura.
O frame contém conteúdo herdado de Pendência; preservados componentes PROA, sem
reproduzir ações de resolução como ações do chatbot.

Consulta com conta SHIPPER real: “Qual o status da FAT-2026-000002?” retornou a
fatura corrigida e APPROVED_FOR_PAYMENT pelo serviço autorizado. Popup revisado
em 1600 e 768 px, sem overflow horizontal. Capturas locais nesta pasta.

Teste de interação cobre abrir, minimizar, preservar conversa e envio externo
somente com opção explícita. Testes backend cobrem ausência de consentimento,
isolamento, consultas locais sem envio externo, payload mínimo, timeout e limite.
90 testes frontend passaram após correção da sobreposição do launcher com toast.
Backend: 124 aprovados, 1 ignorado. Build/lint/Ruff aprovados no bloco.

Sem OPENAI_API_KEY/OPENAI_MODEL no ambiente: integração externa não foi executada.
O estado de indisponibilidade é explícito e não bloqueia consultas locais.
