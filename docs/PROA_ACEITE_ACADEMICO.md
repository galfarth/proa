# PROA — Aceite acadêmico e limites

**Data:** 19/10/2026. Este parecer técnico não substitui avaliação da banca. Não foi encontrada no repositório uma rubrica institucional completa que enumere todos os critérios de aceite do TCC.

## Decisões independentes

| Dimensão | Resultado | Fundamentação |
|---|---|---|
| Aceite funcional do escopo PROA demonstrado | **APROVADO COM LIMITAÇÕES DOCUMENTADAS** | Fluxos operacionais, autorização, multiempresa, cadastro, cotação, seleção, contrato, documentos, financeiro, auditoria, pendências, chatbot, prospecção e administração possuem implementação e testes; E2E financeiro e convite real estão documentados. |
| Fluxo financeiro e autenticação | **APROVADO** | FAT-2026-000003 foi corrigida sem alterar artificialmente valores; trilha e anterior divergência preservadas. Convite real aceito e primeiro login registrados. Nenhum pagamento foi executado. |
| ANTT | **VALIDADO COM JANELA LIMITADA** | Versão oficial SUROC 22/2026 auditada para 30/09–19/10/2026, 272 coeficientes e comparações oficiais registradas. Não usar fora da janela confirmada; a distância é confirmada por usuário. Não homologado pela ANTT. |
| Experimento científico de predição | **EXECUTADO, EXPLORATÓRIO** | Comparação baseline/RLM/SVR/MLP e métricas reais em dataset CONAB documentado. RLM foi a candidata de melhor desempenho no split original, mas diagnóstico de rotas inéditas e disponibilidade de dados impede alegação de generalização operacional. |
| Homologação preditiva operacional | **NÃO APROVADA** | Sem modelo promovido; serviço retorna `MODEL_NOT_TRAINED`. Dataset é pesquisa de preços CONAB, não fretes realizados; datas de disponibilidade não constam. |
| Liberação para produção | **NÃO LIBERADA** | Nenhum deploy autorizado ou realizado. Faltam checklist de ambiente, segurança independente, operação e autorização explícita. |

## Aderência acadêmica demonstrável

O PROA demonstra um sistema de informação logístico multiempresa com autenticação, autorização, cadastros, operação de fretes, propostas, contratação, documentos, faturamento, auditoria e resolução de divergências; inclui referências oficiais ANTT, experimento preditivo rastreável e consultas conversacionais limitadas por permissões. A persistência usa PostgreSQL real e o backend aplica regras, sem depender apenas da interface.

## Ressalvas que precisam ser apresentadas à banca

1. A predição treinada é experimento acadêmico sobre preço de referência CONAB. As features ausentes (produto, embalagem, volume, veículo, eixos) não foram inventadas. O sistema não serve previsão em produção e apresenta estado de indisponibilidade de modelo.
2. Dados são esparsos: 11 competências em 2023-11 a 2026-08; 846 linhas usadas e 22 rejeitadas por correspondência geográfica. O conjunto não representa eventos de transporte/CT-e.
3. O cálculo ANTT tem cobertura persistida/confirmada de 30/09–19/10/2026; datas sem versão validada são recusadas. Nenhuma certificação da Agência é alegada.
4. XMLs do E2E são fixtures sanitizadas, não CT-es fiscais emitidos pelo PROA. O sistema não integra emissão/eventos completos da SEFAZ.
5. A aprovação financeira significa aprovado para pagamento; nenhum pagamento bancário ocorreu.

## Veredito à pergunta de conclusão

**O PROA está 100% pronto para a entrega acadêmica prevista? NÃO é possível afirmar “100%” com a evidência atual.** O aceite funcional do fluxo demonstrado está aprovado com limites e não há P0 observado. Para um “SIM” acadêmico definitivo, é indispensável confrontar estas ressalvas com a rubrica formal da banca e decidir se previsão operacional integrada e eventos de cancelamento CT-e são requisitos obrigatórios. Se forem, continuam P1 abertos; se não forem, documentar sua exclusão formalmente e preservar as limitações no TCC.

Isso não significa que o trabalho não possa ser entregue ou demonstrado: significa que a entrega deve declarar com precisão experimento exploratório, cobertura normativa e limites fiscais, sem apresentar o sistema como produção ou 100% homologado.
