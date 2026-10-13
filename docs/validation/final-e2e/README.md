# Cenário operacional de demonstração — 13/10/2026

Backend FastAPI, Supabase Auth e PostgreSQL reais; contas SHIPPER/CARRIER
separadas em duas janelas Chrome. XMLs sanitizados de demonstração, sem validade
fiscal, explicitamente identificados; não constituem emissão fiscal pelo PROA.
IDs rastreáveis em scenario.json. Não foram usados como dataset de treinamento.

Fluxo inicial: Demanda 96 t → Bid → duas propostas (uma concorrente controlada)
→ seleção da proposta real → contrato a R$ 540,00/t → dois XMLs de 48 t
→ FAT-2026-000002 por R$ 51.920,00 → divergência de R$ 80,00 → pendência.

Regularização executada pela interface com contas reais:

1. SHIPPER devolveu com motivo; snapshot anterior preservado.
2. CARRIER retirou o CT-e 9000001 da composição em correção.
3. Importou demo-03-substituto.xml; associação automática ao contrato único.
4. CT-e antigo ficou SUBSTITUTED, mantendo R$ 26.000,00; novo 9000003 vale
   R$ 25.920,00, conforme 48 t × R$ 540,00/t.
5. CARRIER incluiu o substituto, revisou e reenviou R$ 51.840,00.
6. CARRIER resolveu a pendência com justificativa documental.
7. SHIPPER executou nova análise: diferença zero, nenhum bloqueio.
8. SHIPPER confirmou aprovação para pagamento. Nenhum pagamento foi executado.

Verificação posterior pela API autenticada: APPROVED_FOR_PAYMENT, RESOLVED,
XML antigo SUBSTITUTED sem alteração de valor; auditoria anterior DIVERGENT com
80.00; snapshot da devolução 51920.00, com ator/instante de reenvio preenchidos.
Capturas finais: reaudit-approved.png e issue-resolved.png.

Testes automatizados adicionais cobrem o mesmo ciclo com banco de teste,
isolamento, motivo obrigatório, histórico preservado e tentativa de reenviar
sem corrigir: a aprovação continua bloqueada nesse último caso.
