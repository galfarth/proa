# Carregamento de Minhas propostas

A listagem de propostas repetia consultas de Bid, demanda, empresa, filial e
catálogos para cada registro. A correção anterior de Oportunidades ainda não
abrangia essa montagem. O carregamento de referências agora é compartilhado
pelas duas páginas e executado em lote, somente após os filtros de autorização
e paginação. A resposta, os estados e a separação por empresa/filial permanecem
preservados.

Medição local com o banco hospedado em transação somente de leitura, usando
perfil e vínculo persistidos, sem login HTTP com senha real:

| Implementação | SELECTs da listagem | Tempo local com banco remoto |
| --- | ---: | ---: |
| Anterior | 157 | 4,045 s |
| Em lote | 14 | 0,347 s |

As duas execuções retornaram as mesmas 13 propostas (9 selecionadas, 3 vencidas,
1 enviada), com hash SHA-256 idêntico. São tempos locais, não medição de latência
pública. Nenhuma proposta, convite, contrato ou registro financeiro foi alterado.

Verificação: 62 testes backend aprovados; limite de consultas constante para 1 e
8 registros nas duas páginas, igualdade com os detalhes, filtros e isolamento.
Fluxo CARRIER no navegador aprovado com fixtures, incluindo Minhas propostas.
Ruff, ESLint, TypeScript e build aprovados. Evidência agregada em
`docs/validation/proposals-loading-20261030/verification.json`.
