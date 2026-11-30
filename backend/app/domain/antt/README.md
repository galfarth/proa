# Tabelas oficiais ANTT

O simulador consulta **PostgreSQL**, nunca coeficientes embutidos no algoritmo.
A importação inicial é a Portaria SUROC 22/2026, publicada em 29/09/2026,
vigente em 30/09/2026, diesel S10 R$ 7,33. Revisão normativa em 28/10/2026:
Portaria SUROC 22/2026 permanece como o ato mais recente de coeficientes na
resenha oficial consultada. Esta confirmação cobre até 28/10/2026; não
garante vigência futura nem representa homologação da ANTT.

## Fonte e integridade

- [Política nacional](https://www.gov.br/antt/pt-br/assuntos/cargas/politica-nacional-de-pisos-minimos-de-frete).
- URL direta do ato, publicação, vigência e evidências no manifesto
  `coefficients/2026-09-30.json`.
- Documento oficial integral em `sources/portaria-22-2026.html`, SHA-256 no manifesto.
- Adaptador específico revisado confronta **todos os 272 pares** CCD/CC:
  A=78, B=58, C=78, D=58. A repetição da tabela D no HTML é conferida e descartada.
  Células vazias não são interpoladas nem tratadas como zero.
- O link do DOU disponibilizado pela ANTT retornou HTTP 502 nesta verificação.
  ANTTlegis e a notícia oficial forneceram os dados; a limitação está registrada.

## Atualização controlada

Executar a partir de `backend`:

```sh
.venv/bin/python -m app.domain.antt.update check --output /tmp/antt-review.json
.venv/bin/python -m app.domain.antt.update import --manifest app/domain/antt/coefficients/2026-09-30.json
```

`check` consulta apenas domínios oficiais, com timeout, limite de tamanho e
validação de cada redirecionamento. Lista atos candidatos e hashes para revisão;
não interpreta silenciosamente atos novos nem altera vigências. Formato inesperado,
indisponibilidade ou ausência de atos gera `UPDATE_FAILED`, registrado na versão
persistente e apresentado na UI. Coeficientes anteriores permanecem disponíveis
somente para datas confirmadas. `REVIEW_REQUIRED` também não publica uma nova versão.

Para nova publicação: revisar o ato completo e as datas, arquivar documento oficial,
criar manifesto versionado e adaptador explicitamente revisado (o atual aceita apenas
22/2026), testar cobertura e cálculos, depois importar. A transação é atômica,
serializada no PostgreSQL; encerra a versão anterior sem excluí-la. Reimportação
idêntica é idempotente; alteração de coeficientes de uma versão é rejeitada.
Após nova consulta humana às fontes, `confirmed_through` pode ser estendido mediante
`verification.checked_on` correspondente. Nunca confirmar datas futuras. A consulta
automática isolada não confirma inexistência de norma posterior.

## Cálculo e limites

- Origem/destino cadastrados, data, distância rodoviária e referência são obrigatórios.
  Rota selecionada é validada no backend contra empresa/filial, locais e distância.
  Distância manual exige fonte/roteiro e confirmação do usuário; não existe integração
  de roteamento que confira automaticamente a geometria. Não se usa distância aérea.
- Apenas operação nacional remunerada, diesel e lotação no escopo confirmado.
  Carga própria, TAC-agregado e situações internacionais ficam fora desta interface.
- A composição/caminhão simples; B somente tração; C/D alto desempenho com confirmação
  dos requisitos contratuais. Eixos da composição, suspensos ou não. Classificar cargas
  distintas pelo maior valor fiscal conforme art. 4 §2, não pelo nome do produto.
- Art. 5 §5: configuração de eixos ausente usa imediatamente inferior (ou superior
  se não houver inferior). Isso não autoriza preencher células vazias de carga.
- Decimal: ida = distância × CCD + CC; retorno obrigatório = 0,92 × CCD × distância
  contratual de retorno; pedágio informado é acrescentado. CCD do enquadramento
  selecionado com eixos da composição, conferido inclusive para tabela B na calculadora
  oficial. Ida/retorno arredondados HALF_UP para centavos, depois somados ao pedágio.
- Retorno de contêiner exige enquadramento e distância; frota dedicada por restrição
  sanitária/certificação exige confirmação do operador. Tributos, lucro e demais
  parcelas negociadas não são inventados. Não é previsão de mercado.
- Data sem versão confirmada é bloqueada. Atualmente intervalo confirmado:
  **30/09/2026 a 28/10/2026**; períodos anteriores não têm tabela importada.

## Cotação comercial (simulação)

A formação comercial da cotação é exibida separada do piso legal e não é
determinada pela ANTT. Na tela, a simulação aplica explicitamente:

1. piso do motorista com o raio adicional: `(distância + raio) × CCD + CC`;
2. gross-up pelo ICMS do frete e margem configurados, com o pedágio acrescido
   depois;
3. valor por tonelada da empresa com as premissas comerciais de 4% de ICMS e
   0,925% de PIS/COFINS.

A composição usa o cálculo ANTT salvo e autorizado da filial. Ela é bloqueada
quando existe retorno vazio obrigatório, pois a fórmula comercial fornecida não
define como tratar essa parcela.

O ICMS do frete é preenchido pela rota e data do cálculo salvo. A referência
interestadual cobre as 27 UFs; referências internas verificadas nesta versão:
AM 20%, SC 17% e SP 12%, para o recorte do módulo a partir de 30/09/2026.
As demais UFs internas continuam exigindo indicação manual, sem fallback
interestadual ou substituição pela alíquota de mercadorias. A interface mostra
a fonte, indica ajustes manuais e permite restaurar a referência. Mudanças de
parâmetros invalidam resultados e respostas pendentes da composição.
Datas futuras usam a referência conhecida para simulação, com revalidação.
A revisão das fontes e suas capturas estão em
`docs/validation/icms-autofill-20261031` (removido; disponível no histórico do Git) (raiz do repositório).

As alíquotas e a margem são editáveis. A sugestão interestadual é apenas
referência da [Resolução do Senado 22/1989](https://legis.senado.leg.br/norma/586152/publicacao?tipoDocumento=RSF&tipoTexto=ATU): 7% nas operações do Sul/Sudeste (exceto ES) para Norte/Nordeste/Centro-Oeste/ES e 12% nas demais rotas interestaduais abrangidas. Operações internas, benefícios e regimes especiais podem mudar a regra. A simulação não determina enquadramento tributário nem substitui validação fiscal. A alíquota de 4% da [Resolução do Senado 13/2012](https://legis.senado.leg.br/norma/586999/publicacao?tipoDocumento=RSF&tipoTexto=ATU) refere-se a bens e mercadorias importados; não é aplicada automaticamente à prestação de transporte. As bases comerciais de 4% de ICMS e 0,925% de PIS/COFINS usadas no cenário ELEVA também são premissas editáveis, sem afirmação de aplicabilidade universal.

No cenário de referência informado (R$ 12.793,98 de piso, R$ 1.143,20 de
pedágio, 7% ICMS frete, 5% margem, 4% ICMS ELEVA e 0,925% PIS/COFINS), as
fórmulas acima resultam em R$ 15.681,81 (transportadora) e R$ 16.494,15
(ELEVA). Os centavos podem diferir da referência em R$ 15.681,82 por política
de arredondamento intermediário. A tonelada usa 37 t e resulta em R$ 423,83 e
R$ 445,79, respectivamente. O piso de R$ 12.793,98 não é reproduzível com os
parâmetros informados sem o tipo de carga, categoria operacional e regra para
o raio de 50 km. Para Granel sólido, tabela A, 7 eixos e 1.396 km sem retorno
vazio, a calculadora oficial consultada calcula R$ 12.311,65; o resultado varia
com o enquadramento e os parâmetros regulatórios selecionados.

`antt_versions` preserva metadados; `antt_coefficients` usa Numeric(14,4)/(14,2);
`antt_calculations` mantém snapshot, ator, empresa/filial, versão e hash. Triggers
impedem UPDATE/DELETE de coeficientes e memórias; RLS sem acesso direto anon/authenticated.
Histórico autenticado retorna somente a filial autorizada. Simulação salva permanece
reproduzível após refresh, sem recalcular com coeficientes novos.

Evidências e cenários da calculadora oficial em `docs/validation/antt-official/` (removido; disponível no histórico do Git).

## Limite da revisão regulatória

A calculadora e o catálogo bloqueiam datas posteriores a `confirmed_through`,
mesmo quando `effective_until` é nulo. A revisão de 28/10/2026 confrontou os
272 pares CCD/CC com o ato oficial consultado; quatro cenários A/B/C/D foram
comparados no navegador com a calculadora oficial. Uma nova data exige nova
consulta às fontes e importação controlada dos metadados revisados.
Veja `docs/final-acceptance/VALIDACAO_ANTT.md` (removido; disponível no histórico do Git).
