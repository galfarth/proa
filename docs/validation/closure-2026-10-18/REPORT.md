# Validação autenticada — 18/10/2026

FastAPI, PostgreSQL/Supabase e autenticação reais, sessões separadas SHIPPER e
CARRIER. Ações via API da aplicação com sessão do navegador; telas de contrato
conferidas após navegação/refresh. Não representa execução por cliques de todos
os formulários nem novo E2E financeiro integral.

- Demanda DEM-2026-000001: 6048276d-e8ef-4795-bbbf-f5164dd80c46.
- Bid OPEN publicado: 62494022-5371-41f3-83a9-010503d633d9.
- Proposta: a9954ac5-9c44-4a64-9fad-4f781829ccaa.
- Seleção: 38b0dd9b-57cd-4a08-8747-06e4bbda93b5.
- Contrato CTR-2026-000001: 9a686a3e-a8a3-4958-a7ff-e2df227e11c4, ACTIVE.

Dados marcados DEMO, sem oferta comercial real: 32 t, R$ 17.280,00, mínimo
30 t/veículo e máximo operacional de 9 eixos. Capacidade existente: 32 t/6 eixos.
A restrição textual da capacidade produziu PARTIAL. Tentativa de enviar sem
conferência bloqueada com 422; após confirmação, SUBMITTED. Comparação e seleção
executadas pelo SHIPPER, snapshot de compatibilidade preservado no contrato.
CARRIER consultou o contrato próprio e recebeu 403 ao tentar comparação.
As duas telas mostraram os perfis corretos; CARRIER não mostrou cancelar contrato.

O gerador de XML sanitizado parou porque as referências municipais deste
contrato não contêm município/UF completos. Nenhum XML foi importado nem dados
geográficos foram inventados. Novo trecho contrato→XML→fatura→auditoria continua
pendente para este cenário; é necessário um contrato com locais completos.

Releitura autenticada do cenário financeiro anterior: FAT-2026-000002 segue
APPROVED_FOR_PAYMENT por R$ 51.840,00, com auditoria APPROVED e duas auditorias
DIVERGENT preservadas. A regularização original está documentada em
../final-e2e/README.md. Não houve alteração dos valores ou histórico.

Sem alteração de código ou schema nesta rodada; resultados automatizados
permanecem os da rodada anterior (174 backend, 100 frontend). Capturas reais
das duas telas em 1600 px acompanham este relatório.
