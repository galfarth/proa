# Simplificação ANTT — 15/10/2026

Formulário exige data, distância, tabela, carga, eixos e confirmação. Rota é opcional.
Produto, volume, embalagem e veículo comercial não são necessários no simulador isolado.
Previsão e referência de mercado permanecem na página preditiva. Memória expansível.

Figma LIVE 145:7474 e 163:10943 consultados (contexto, screenshot, assets).
Campos simplificados conforme autorização; componentes, identidade e shell preservados.
Valores ilustrativos e confiança fictícia do protótipo não foram reproduzidos.

Sessão SHIPPER real, FastAPI e PostgreSQL: A / Granel sólido / 6 eixos /
1.000 km / 15-10-2026 = R$ 8.244,11 (CCD 7,5641; CC 680,01).
Primeira tentativa atingiu timeout; formulário permaneceu preenchido e nova tentativa
retornou HTTP 200. Não foi necessário alterar valores ou autenticação.
Capturas reais 1600, 1366, 1024, 768: sem overflow horizontal.

Fonte oficial reconsultada em 14/10/2026: ANTTlegis, Portaria SUROC 22/2026,
vigente em 30/09/2026, vinculada no resultado e no JSON versionado.
Limite: fórmula-base de lotação A/B/C/D; pedágio e demais parcelas não incluídas
não são apresentadas como orçamento regulatório completo.

Validação: backend completo 127 aprovados / 1 ignorado, Ruff aprovado;
frontend build/lint e teste de inteligência aprovados. Alembic local/remoto 0017,
sem drift. Nenhuma nova migration necessária.
Fatura FAT-2026-000002 reconsultada pela API: APPROVED_FOR_PAYMENT, R$ 51.840,00.
