# ICMS automático na composição comercial

O ICMS do frete passa a ser preenchido por origem, destino e data do cálculo
ANTT selecionado, incluindo o caso AM → AM do relato. Não há consulta externa
na abertura do formulário. A alíquota é uma referência geral para simulação
comercial; benefícios, regime da transportadora, reduções de base e transporte
exclusivamente municipal não são determinados somente pelas UFs.

Cobertura desta versão:

- Interestadual: 7% do Sul/Sudeste, exceto ES, para Norte/Nordeste/Centro-Oeste/ES;
  12% nas demais combinações entre UFs diferentes. Resolução do Senado 22/1989,
  art. 1º; a função não aplica os 4% de mercadorias importadas ao frete rodoviário.
- AM interno: 20%, LC AM 19/1997, art. 12, I, b, redação da LC 244/2023.
- SC interno: 17%, RICMS/SC art. 26, I; Consulta COPAT 4/2021 esclarece que os
  12% de transporte de passageiros/mercadorias a contribuinte não são a regra
  para a prestação de transporte de cargas.
- SP interno: 12%, RICMS/SP art. 54, I.
- Outras UFs internas: indicação manual, pois suas regras não foram verificadas
  nesta alteração. Não se apresenta cobertura tributária nacional integral.

O recorte interno começa em 30/09/2026, primeira versão ANTT utilizada no módulo;
é um limite de cobertura implementada, não data de vigência das leis estaduais.
Fontes verificadas em 31/10/2026 UTC. Datas futuras conservam apenas referência
conhecida para simulação e mostram necessidade de revalidação. URLs, bytes
originais comprimidos e hashes estão em `validation/icms-autofill-20261031`.

O usuário pode ajustar o percentual; a tela identifica a edição e oferece a
restauração do ICMS de referência. Trocar rota/data remove a composição antiga.
Editar valores durante uma requisição cancela a resposta anterior, para impedir
exibição de resultado calculado com um percentual diferente do exibido.
O piso ANTT e os percentuais comerciais da planilha permanecem separados.

Verificação: regras puras (incluindo as 702 combinações interestaduais),
regressão de cotação futura e integração navegador → FastAPI → composição com
coeficientes oficiais persistidos. No cenário AM → AM, 1.000 km, granel sólido,
6 eixos, tabela A, raio/pedágio zero, 48 t e margem 5%, a API recebe ICMS 20%
e devolve frete transportadora de R$ 10.992,15. A identidade é fixture e o banco
é SQLite temporário; não foram criadas operações na base hospedada. Capturas
em 1440×900 e 390×900, sem rolagem horizontal, preservam a estrutura da tela.
