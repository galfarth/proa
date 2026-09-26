# Proposta — preservar os dados da publicação do Bid

Status: proposta de evolução; não implementada na Fase 2C.

## Problema

Os cadastros são reutilizáveis e editáveis. Uma publicação precisa conservar os
dados operacionais apresentados às transportadoras, mesmo que locais, produtos
ou rotas sejam atualizados depois. Os textos legados da demanda são preservados,
mas não equivalem a um registro completo e imutável de cada publicação.

## Recorte proposto

Adicionar um documento JSONB versionado ao Bid e preenchê-lo na primeira
publicação, na mesma transação que altera o status. Capturar IDs e códigos,
nomes, endereços de origem/destino, produto, embalagem, unidade, volume,
veículo/requisitos, rota/distância, datas de carregamento e condições de entrega.
Valores ausentes permanecem ausentes; não inferir dados históricos.

Somente a API constrói o documento a partir das referências autorizadas. O
cliente não envia o snapshot. Publicação repetida não deve sobrescrever o
documento, e alterações futuras dos cadastros não devem propagá-lo. O banco deve
impedir sua alteração após a primeira publicação. Não introduzir event sourcing.

Não incluir valor-alvo, observações internas operacionais/comerciais ou outros
dados internos na projeção retornada à Transportadora. Manter a autorização por
convite, empresa e filial antes de retornar qualquer snapshot.

## Compatibilidade e decisões anteriores à implementação

- Bids antigos mantêm as informações legadas, identificadas como tal; não gerar
  retroativamente um retrato que aparente representar a publicação original.
- Cada nova rodada tem seu próprio documento, depois de definidas as regras
  de abertura/republicação. A proposta não autoriza novas transições de status.
- Definir como a interface distingue dados publicados dos cadastros atuais.
- Definir versionamento do JSON e política para eventual correção operacional,
  preservando o histórico em vez de substituir silenciosamente a publicação.

## Critérios de aceite

Testar atomicidade e concorrência na publicação, idempotência, imutabilidade no
banco, edição posterior do catálogo, leitura de Bids legados, múltiplas rodadas
e ausência de dados internos nas respostas da Transportadora.
