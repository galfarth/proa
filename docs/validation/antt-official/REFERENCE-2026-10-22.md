# Conferência parcial da referência ELEVA — 22/10/2026

A imagem não informa data da operação, tipo de carga, contratação de composição
ou tração, nem enquadramento de alto desempenho. Assim, não identifica uma
tabela e um coeficiente ANTT. O raio de 50 km também não define, por si só,
distância adicional ou retorno obrigatório. Não se deve presumir essas parcelas.

Como exemplo verificável, sem atribuí-lo à imagem: na Portaria SUROC 22/2026,
para 08/10/2026, tabela A, granel sólido, sete eixos e 1.396 km, os coeficientes
são CCD 8,2316 e CC 820,34. A fórmula-base resulta em R$ 12.311,65; somando
R$ 1.143,20 de pedágio informado, R$ 13.454,85. O valor por 37 toneladas da
imagem é consistente por arredondamento com R$ 12.793,98 / 37 = R$ 345,78,
mas não comprova a origem do piso de R$ 12.793,98. O mesmo vale para os valores
comerciais: a imagem não explicita as bases de incidência, a ordem dos acréscimos,
o tratamento dos tributos ou a definição do raio. Não é possível reconstruir sua
fórmula com segurança apenas a partir dos resultados exibidos.

## Fórmulas posteriormente fornecidas pelo usuário

- Piso motorista da planilha: `(distância + raio) × CCD + CC`, com coeficientes
  selecionados pelo número de eixos. O raio é um acréscimo da planilha; não se
  deve acrescentá-lo automaticamente à distância da calculadora oficial ANTT.
- Piso motorista por tonelada: `piso motorista / peso em toneladas`.
- Frete ELEVA por tonelada: `frete transportadora por tonelada / 0,95075`.
  O divisor corresponde a `1 − 4% − 0,925%`, na fórmula informada.
- F12 = F11 / peso; F11 = piso motorista / C22 + pedágio; C22 =
  (100 − C21) / 100; F14 é o pedágio; C21 = (ICMS + margem) × 100,
  conforme a formatação percentual das células de origem.
- A composição não inclui retorno vazio e é bloqueada quando ele é obrigatório.
  Valores intermediários mantêm precisão decimal e são arredondados na apresentação.

Não foram informados a data, a classificação da carga nem o enquadramento que
identificariam os coeficientes da planilha. A inclusão do raio explica uma
diferença de metodologia, mas não comprova a origem do valor da imagem.

O piso regulatório e uma cotação comercial são conceitos distintos. Pedágio,
tributos e margem devem ser identificados e tratados conforme as condições e
regras aplicáveis, sem atribuir percentuais da imagem à metodologia ANTT.
Fontes consultadas: [Portaria SUROC 22/2026](https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=7782&cod_modulo=421&link=S&numeroAto=00000022&orgao=SUROC%2FANTT%2FMT&seqAto=000&tipo=POR&valorAno=2026)
e [legislação da política de pisos](https://www.gov.br/antt/pt-br/assuntos/cargas/politica-nacional-de-pisos-minimos-de-frete/legislacao).
A consulta pontual não é revisão exaustiva de atos posteriores nem autoriza
estender a cobertura persistida, atualmente confirmada até 19/10/2026.

Esta conferência é parcial: não houve validação em PostgreSQL/Supabase, revisão
completa das telas e cadastros, nem homologação da aplicação ou implantação.

## Conferência adicional com as fórmulas informadas

Usando o exemplo explicitamente hipotético acima (tabela A, granel sólido,
7 eixos, CCD 8,2316 e CC 820,34), com raio 50 km, peso 37 t, ICMS
do frete 7%, margem 5% e pedágio R$ 1.143,20, a composição da
planilha resulta em motorista R$ 12.723,23 (R$ 343,87/t), transportadora
R$ 15.601,42 (R$ 421,66/t) e empresa R$ 443,50/t. A fórmula mantém
a precisão intermediária. Esses resultados diferem da imagem porque os
coeficientes e o enquadramento daquela planilha não foram informados; não
comprovam erro na imagem. O piso legal sem raio permanece R$ 12.311,65.
A taxa de 4% e os 0,925% são premissas da planilha para a empresa,
separadas dos 7% informados no frete, e exigem conferência fiscal.
