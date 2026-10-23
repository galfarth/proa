# Tabelas oficiais ANTT

O simulador consulta **PostgreSQL**, nunca coeficientes embutidos no algoritmo.
A importação inicial é a Portaria SUROC 22/2026, publicada em 29/09/2026,
vigente em 30/09/2026, diesel S10 R$ 7,33. Revisão normativa em 19/10/2026:
não foi identificado ato posterior de coeficientes nas fontes oficiais consultadas.
Isso não garante vigência futura nem representa homologação da ANTT.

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
  **30/09/2026 a 19/10/2026**; períodos anteriores não têm tabela importada.

`antt_versions` preserva metadados; `antt_coefficients` usa Numeric(14,4)/(14,2);
`antt_calculations` mantém snapshot, ator, empresa/filial, versão e hash. Triggers
impedem UPDATE/DELETE de coeficientes e memórias; RLS sem acesso direto anon/authenticated.
Histórico autenticado retorna somente a filial autorizada. Simulação salva permanece
reproduzível após refresh, sem recalcular com coeficientes novos.

Evidências e cenários da calculadora oficial em `docs/validation/antt-official/`.

## Crit?rio de uso da tabela

A partir desta altera??o, a ?ltima vers?o cadastrada sem fim de vig?ncia pode ser usada ap?s a data da ?ltima confer?ncia. A data de confer?ncia permanece registrada e n?o comprova aus?ncia de atualiza??o posterior. Novas vers?es exigem revis?o e importa??o manual; datas fora de uma vig?ncia expl?cita continuam bloqueadas.
