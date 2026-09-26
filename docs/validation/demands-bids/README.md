# Demandas, Bids e propostas

O fluxo implementado cobre rascunho de demanda, publicação para transportadoras
convidadas, envio de proposta, propostas próprias e propostas recebidas.
Comparação, negociação, seleção e geração de contrato continuam pendentes.

As imagens `figma-*` registram as referências obtidas para as telas. As capturas
atuais, após a adoção dos cadastros por ID, ficam em
[`../master-data/quotation/`](../master-data/quotation/).
Resultados e limites da validação estão no
[relatório da Fase 2C](../master-data/README.md).

## Teste assistido com contas reais

Com API e frontend em execução, use as duas contas existentes de desenvolvimento,
vinculadas às empresas criadas pelo seed. A empresa e filial precisam estar
selecionadas antes de criar a demanda ou enviar a proposta.

```sh
# frontend/ — e-mails das contas existentes; nenhuma senha em variável
PROA_E2E_SHIPPER_EMAIL='embarcador@example.com' \
PROA_E2E_CARRIER_EMAIL='transportadora@example.com' \
node scripts/validate-quotation-live.mjs
```

Digite a senha privadamente na janela Chrome aberta, primeiro como Embarcador,
depois como Transportadora e por fim novamente como Embarcador. O script não
lê a senha e não exporta sessões, tokens, HAR ou traces.

O roteiro grava quatro cadastros privados identificados por `E2E-<timestamp>`
(produto, origem, destino e embalagem), uma demanda, um Bid e uma proposta no
banco de desenvolvimento. Usa a unidade global TON e deixa veículo opcional.
Esses registros persistem: não execute em ambiente de produção nem confunda
o roteiro com o teste transacional que desfaz os dados ao terminar.

O sucesso gera `live-result.json` e capturas `live-*`. A ausência desse resultado
significa que a validação assistida não está comprovada. Nesta revisão o
roteiro recebeu ajustes de compatibilidade, mas não foi executado com as
credenciais reais do operador.
