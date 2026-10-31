# Carregamento de oportunidades da Transportadora

A tela relatou falha de conexão em vez de mostrar oportunidades existentes.
O limite de espera do cliente é de 10 segundos. A montagem da página repetia
consultas de demanda, catálogos, empresa, filial e propostas para cada item.
O pequeno resumo do dashboard podia responder enquanto a página completa
excedia o prazo no ambiente publicado.

A página agora carrega em lote somente os Bids autorizados da página e suas
referências. As propostas da Transportadora continuam limitadas aos vínculos
permitidos. O ranking consulta os concorrentes somente para a posição já
prevista no contrato da API, sem serializar suas propostas. Os objetos de
referência ficam retidos durante a serialização para evitar novas consultas
pela identidade fraca da sessão SQLAlchemy. O detalhe individual mantém o
comportamento existente.

No mesmo banco hospedado e com vínculo CARRIER persistido, a transação de
leitura retornou 18 oportunidades (1 OPEN, 8 UNDER_REVIEW, 9 AWARDED):

| Implementação | SELECTs da listagem | Tempo local com banco remoto |
| --- | ---: | ---: |
| Anterior | 315 | 8,136 s |
| Em lote | 14 | 0,367 s |

O hash SHA-256 da resposta completa foi idêntico nas duas execuções. O tempo
é uma medição local, não promessa de latência pública. Nenhum registro de
negócio foi alterado por essa validação; não houve login HTTP com senha real.
Cobertura nacional declarada não cria convites automaticamente: somente
Bids já autorizados continuam visíveis.

Validação: 61 testes backend aprovados (cotação, isolamento, seleção, cadastros,
frota e autenticação); inclui limite de consultas independente de 1 ou 8 itens,
comparação da página com os detalhes e privacidade em SEALED/TARGET/RANKING.
O fluxo CARRIER no navegador passou com fixtures: oportunidade, envio de
proposta, filtros e sessão. Ruff, ESLint, TypeScript e build verificados.
Evidência: `docs/validation/opportunities-loading-20261031/verification.json`.
