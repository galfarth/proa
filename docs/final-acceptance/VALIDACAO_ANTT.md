# Validação ANTT

Conferência dos coeficientes em 29/10/2026; comparação com a calculadora oficial realizada em 28/10/2026. Portaria SUROC 22, de 28/09/2026, publicada em 29/09, vigente desde 30/09/2026. Registro SUROC e ato integral consultados; não foi identificado ato posterior de coeficientes nas fontes consultadas. Sem promessa de monitoramento contínuo.

Fontes oficiais:

- [ANTTlegis — registro SUROC](https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirResenhaAnoAto&cod_menu=7782&cod_modulo=421)
- [Calculadora oficial](https://calculadorafrete.antt.gov.br/)
- O HTML da calculadora não é distribuído, pois contém um campo anti-CSRF transitório. Foram preservados resultados públicos e screenshots, sem cookies ou tokens.
- A URL integral do ato e hashes estão no manifesto e em `evidence/official-source-check.json`.

## Coeficientes e enquadramento

A: composição completa/conventional, 78 pares. B: unidade de tração/conventional, 58. C: composição completa/alto desempenho, 78. D: unidade de tração/alto desempenho, 58. Total 272. Extração do ato recém-baixado coincide integralmente com o manifesto. Não houve edição dos valores oficiais.

Piso básico = distância × CCD + CC. Decimal com arredondamento monetário HALF_UP. Retorno obrigatório é discriminado (0,92 × CCD × distância de retorno), assim como pedágio. Categoria, composição e alto desempenho exigem confirmação; células vazias não são interpoladas. Configuração de eixos não listada segue regra documentada do ato consolidado, sem substituir categoria de carga. Distância exige referência/confirmacão humana.

| Tabela/carga/eixos/km | PROA e calculadora oficial | Diferença |
|---|---:|---:|
| A / granel sólido / 6 / 1.000 | R$ 8.244,11 | R$ 0,00 |
| B / granel sólido / 9 / 2.434 | R$ 20.337,47 | R$ 0,00 |
| C / carga geral / 3 / 250 | R$ 1.304,34 | R$ 0,00 |
| D / granel líquido / 7 / 840 | R$ 5.433,11 | R$ 0,00 |
| B / conteinerizada / 6 / 500 + retorno vazio | R$ 7.123,84 | R$ 0,00 |

Caso solicitado: CCD 7,5641; CC 680,01; 1.000 × 7,5641 + 680,01 = 8.244,11, para tabela A, granel sólido, seis eixos, composição completa, sem adicionais.

## Vigência e indisponibilidade

A última conferência registrada no manifesto permanece 28/10/2026; ela não é data de vencimento regulatório. O modo padrão da API (`purpose=CONFIRMED_DATE`) continua restrito às datas conferidas. O simulador envia explicitamente `purpose=QUOTE_SIMULATION` e aceita datas posteriores à conferência com os coeficientes conhecidos, inclusive 2027, preservando `requires_revalidation`, `reference_date`, a versão e o aviso. A simulação não certifica o piso vigente numa data futura; revalidar antes da contratação e da operação.

Datas anteriores à primeira vigência ou posteriores a um fim de vigência conhecido continuam bloqueadas nos dois modos. A seleção considera a versão mais recente iniciada até a operação; não retorna a uma versão anterior porque a sucessora ainda não foi conferida para a data. Curvas, memória salva e composição comercial preservam o caráter de simulação.

Coeficientes e memórias preservam versão, hash e origem. Sem catálogo validado o sistema falha explicitamente. Indisponibilidade do site não autoriza inventar/atualizar coeficientes; o modo confirmado continua limitado ao período conferido; o modo cotação explicita o uso provisório dos coeficientes conhecidos. Datas anteriores exigem outras versões oficiais, não reutilização da atual.

Retorno, categorias e exceções possuem regressões; os 272 pares possuem casos automatizados. Prints oficiais `antt-official-*.png`, entradas e saídas em JSON. Piso regulatório é distinto de preço de mercado e de simulação tributária/comercial.

O caso A de referência também foi preenchido e calculado pela interface autenticada do PROA, com API e PostgreSQL reais. Resultado salvo com `calculation_id`, R$ 8.244,11, em `evidence/antt-authenticated-calculation.json` e `live-antt-calculated.png`.

Os snapshots integrais de ato e registro estão comprimidos em `.html.gz`; descompactar preserva os bytes correspondentes aos hashes registrados. Logs `.txt` removem sequências ANSI e espaços finais; saídas originais `.log` permanecem locais.

## Regressão da cotação futura — 29/10/2026

Os 272 pares extraídos novamente do ato coincidem com o manifesto; o registro consultado lista a Portaria 22/2026 como a mais recente entre as portarias SUROC exibidas. Fonte, acesso e hashes em [source-review.json](../validation/antt-future-quotes-20261029/source-review.json). Os novos downloads brutos foram preservados localmente em `.tmp/antt-future-20261029/`; o original da versão segue versionado em `backend/app/domain/antt/sources/`.

A integração da interface com a API e SQLite local calculou R$ 8.244,11 para 15/01/2027 (A, granel sólido, seis eixos, 1.000 km, sem adicionais), exibiu o aviso, gerou as duas curvas e recuperou a memória após recarregar. Coeficientes reais; identidade, empresa e operação são fixtures isoladas, sem documento fiscal real. Resultado em [real-calculation.json](../validation/antt-future-quotes-20261029/real-calculation.json); capturas de uma tela em 1440 e 390 px na mesma pasta.

Backend completo: 528 aprovados, 2 ignorados (PostgreSQL opt-in). Frontend completo: 130 aprovados, mais 1 integração nova ANTT real aprovada separadamente. Ruff, ESLint, TypeScript e build aprovados; permanece o aviso conhecido de bundle acima de 500 kB. Sem migração ou alteração do banco hospedado.
