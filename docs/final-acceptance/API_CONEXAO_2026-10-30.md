# Conexão da API e carregamento dos dois perfis

A mensagem genérica relatada pode representar rede, prazo excedido ou falha de
transporte no navegador. A verificação pública confirmou frontend 200, prontidão
200, preflight CORS autorizado 200 e uma chamada real pelo navegador a partir
do Netlify até o Render retornando 401 para token propositalmente inválido.
Não foram solicitados tokens/senhas reais nem inspecionada a sessão do usuário;
essa chamada não autenticada, o transporte entre os domínios funcionou.

O Embarcador ainda tinha repetição de consultas na lista de Demandas. Ela agora
carrega referências, rodadas, responsáveis e contagens de propostas em lote,
respeitando a página e as empresas/filiais autorizadas. Medição local sobre o
banco hospedado em transação somente de leitura: primeira página de 20 registros,
21 demandas no total, de 218 SELECTs / 5,836 s para 15 SELECTs / 0,391 s. O hash
da resposta permaneceu idêntico; esses tempos não são promessa de latência pública.
O teste de limite de consultas agora cobre Demandas, Oportunidades e Minhas
propostas e verifica igualdade com os detalhes e isolamento por perfil.

A camada comum de requisições utiliza AbortController e eventos padronizados,
sem exigir AbortSignal.any ou AbortSignal.timeout do navegador. O prazo é de
30 segundos, mantendo cancelamento imediato ao trocar contexto. Erros de prazo
excedido e HTTP 502/503/504 têm mensagens próprias. Gravações não são repetidas
automaticamente. Credenciais, destino HTTPS, autorização e segurança de caminhos
relativos são preservados.

Validação: 547 testes backend aprovados / 2 opt-in remotos ignorados. Na suíte
completa de interface, 143 testes passaram e um falhou porque esperava a mensagem
antiga de HTTP 503. A expectativa foi atualizada para a nova mensagem específica,
e esse fluxo foi repetido com sucesso, incluindo a troca de filial sem reutilizar
o rascunho anterior. Os cinco novos testes de transporte cobrem ambos os perfis,
resposta após 10 segundos, limite de 30 segundos, gravação única e cancelamento.
Ruff, ESLint, TypeScript e build aprovados. Evidência agregada em
`docs/validation/api-connection-20261030/verification.json`.
