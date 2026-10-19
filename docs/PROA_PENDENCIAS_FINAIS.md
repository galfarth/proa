# PROA — Pendências finais

Atualizado em 19/10/2026. P0 significa bloqueador técnico/crítico observado; P1 depende do requisito acadêmico formal; P2 é risco/limitação que não impede a demonstração validada; P3 é evolução futura.

| Prioridade | Pendência | Impacto e evidência | Ação para encerrar |
|---|---|---|---|
| P0 | Nenhuma pendência P0 observada nesta auditoria | Fluxo financeiro real em ambiente dev, convite real, isolamento e suítes passaram | Manter controles; não interpretar como liberação de produção |
| P1 condicional | Previsão integrada continua `MODEL_NOT_TRAINED` | Candidata exploratória treinada, sem promoção; diagnósticos apontam limites de disponibilidade histórica e generalização | Se banca exigir previsão operacional: obter dados as-of/operacionais, nova validação temporal externa e decisão acadêmica de promoção |
| P1 condicional | Ingestão de cancelamento fiscal CT-e não automatizada | Estados suportados e bloqueios existem, mas não há integração SEFAZ/eventos | Se requisito exigir: especificar fonte autorizada de eventos e implementar/testar; não emitir CT-e pelo PROA |
| P1 fora de período | Tabela ANTT não cobre datas anteriores a 30/09/2026 nem posteriores a 19/10/2026 | Cálculo fora da vigência confirmada permanece bloqueado, por segurança | Revisar ato oficial aplicável e importar versão com testes de fronteira antes de ampliar janela |
| P2 | Distância rodoviária é informada/confirmada, não calculada por provedor de rotas | Um número incorreto afeta o cálculo ANTT; evidência e limitação em relatório ANTT | Integrar fonte rodoviária licenciada ou manter confirmação humana explícita e fonte registrada |
| P2 | Evidência CONAB é exploratória e temporalmente limitada | 846 linhas usadas, 11 competências esparsas; target de pesquisa R$/t, não frete realizado; datas de publicação ausentes | Não apresentar como preço contratado; ampliar dados/proveniência e validar previsão as-of |
| P2 | Integração e-mail requer configuração por ambiente | Convite real comprovado em desenvolvimento; SMTP/redirect do ambiente de publicação precisa ser verificado | Configurar Supabase Auth/SMTP/domínio/URLs e testar caixa autorizada no ambiente alvo |
| P2 | Ainda não existe aceite de produção | Deploy foi deliberadamente omitido | Autorizar e executar checklist separado de publicação, segurança, backup, observabilidade e rollback |
| P2 | Não foi feito pentest nem teste de carga | As suítes cobrem segurança funcional, mas não substituem avaliação especializada | Agendar antes de expor publicamente ou tratar dados operacionais sensíveis |
| P3 | Notificações sem inbox completo e Help informativa | Não afeta fluxo principal nem estados de negócio | Evoluir se exigido pelo uso operacional |
| P3 | Integração SEFAZ completa, pagamento, assinatura eletrônica, OCR/ERP | Explicitamente fora do escopo entregue | Planejar como módulos futuros, sem simular execução no PROA |

**Conclusão de pendências:** nenhum P0 foi identificado. P1 acadêmico só pode ser fechado contra o documento de requisitos/rubrica da banca. O sistema pode ser demonstrado com as limitações acima; não deve ser descrito como homologado para operação em produção.
