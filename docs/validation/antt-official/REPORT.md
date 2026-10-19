# ANTT — verificação de 16–17/10/2026

## Entrega

272 pares oficiais CCD/CC no PostgreSQL: A=78, B=58, C=78, D=58.
Portaria SUROC 22/2026, publicação 29/09, vigência 30/09, diesel R$ 7,33.
Registro SUROC consultado novamente em 17/10: nenhum ato posterior de coeficientes
identificado. Isso não garante vigência futura nem representa homologação da ANTT.

Migration `20261016_0019`: versões, coeficientes, memórias, FKs/índices, RLS e
triggers de imutabilidade. Upgrade/downgrade/upgrade e importação testados em
transação revertida antes de aplicar ao Supabase. Nenhuma tabela anterior alterada.
Alembic local/remoto no mesmo head; `alembic check` sem diferenças.

Origem/destino, contexto empresa/filial, data, fonte rodoviária, enquadramento,
eixos, CCD/CC, retorno, pedágio, hash e versão compõem o snapshot persistido.
Rota busca os locais por ID; backend rejeita distância/locais/empresa incompatíveis.
Corrigido pressuposto de que Route possuiria branch_id: catálogo é da empresa,
e autorização da filial vem da membership.

POST autenticado com rota de desenvolvimento cadastrada de 100 km, A, granel sólido,
6 eixos: **R$ 1.436,42**, HTTP 200, memória `f8045260-6f38-472a-b80c-a746b6a31abe`.
Persistência/histórico após refresh conferidos. Valida a integração, não certifica
a distância geográfica cadastrada. Consultas manuais existentes foram preservadas.

## Conferência independente

https://calculadorafrete.antt.gov.br/ acessada em 16/10.
Resultados em `calculator-comparisons.json`; screenshot do retorno da tabela B.

| Tabela | Carga | Eixos | km | Ida oficial = PROA |
|---|---|---:|---:|---:|
| A | Granel sólido | 6 | 1.000 | R$ 8.244,11 |
| B | Granel sólido | 9 | 2.434 | R$ 20.337,47 |
| C | Carga Geral | 3 | 250 | R$ 1.304,34 |
| D | Granel líquido | 7 | 840 | R$ 5.433,11 |
| B | Conteinerizada | 6 | 500 | R$ 4.002,14 |

Último caso: retorno de 500 km = R$ 3.121,70; total R$ 7.123,84 em ambos.
Calculadora oficial sem seleção histórica de data: limites de vigência foram
confrontados com o ato publicado nos testes, não simulados nessa UI oficial.

## Qualidade

- Backend `pytest -q`: 156 aprovados, 1 opt-in ignorado.
- PostgreSQL `PROA_TEST_REMOTE=1 ... tests/test_remote_quotation.py`: 1 aprovado,
  transação revertida e dados reais preservados.
- Ruff aprovado; frontend completo 95 aprovados; regressão adicional rota/ANTT aprovada.
- Build/TypeScript/lint aprovados; aviso preexistente de chunk >500 kB permanece.
- Figma LIVE 145:7474 e 163:10943 consultados. Valores demonstrativos do protótipo
  e confiança de modelo não foram reproduzidos.
- Evidências reais em 1600/1366/1024/768, sem overflow horizontal. `real-antt-*`
  usa sessão/banco reais; `intelligence-*` usa testes com API controlada.

## Correções das imagens anexadas

Empresa CARRIER: parâmetro inválido `is_active` substituído por `active`.
Teste verifica consulta, revisão/salvamento e refresh.
Auditorias: SLA não configurado substituído por total real filtrado; coluna exibe
data de início existente. Nenhum prazo foi inventado.

## Limitações

- DOU direto retornou HTTP 502; ANTTlegis, notícia ANTT e calculadora consultados.
- Atualizador identificou candidatos no portal/registro, mas endpoint de texto
  consolidado retornou formato/redirecionamento inesperado. `UPDATE_FAILED`
  persistido e exibido; dados preservados. Revisão manual confirmou até 17/10.
- Adaptador aceita somente ato revisado SUROC 22/2026. Novo ato exige revisão,
  manifesto/adaptador e testes antes da importação; não há scraping genérico.
- Só há versão importada a partir de 30/09/2026. Datas anteriores ou posteriores
  a 17/10 bloqueadas até importação/revisão correspondente.
- Distância de rota ou fonte manual confirmada: sem provedor que confira
  automaticamente a geometria do percurso. Exige conferência operacional.
- Implementação não é homologada/certificada pela ANTT.

## Revalidação de fechamento — 17/10/2026

O ato oficial foi baixado novamente e interpretado pelo importador controlado.
Os 272 pares CCD/CC por categoria/carga/eixos corresponderam exatamente aos
registros PostgreSQL da versão SUROC-22-2026 (comparação Decimal). O banco possui
uma versão, 272 coeficientes e seis cálculos históricos. A consulta ao índice
ANTTLegis não identificou ato posterior de atualização dos pisos nesta conferência.
A cobertura confirmada permanece de 30/09 a 17/10/2026. Esta rodada confrontou
o texto normativo; as conferências anteriores com a calculadora permanecem
registradas acima, sem alegação de uma nova execução da calculadora nesta rodada.

## Consulta oficial adicional — 19/10/2026

Foram reabertas as páginas oficiais ANTT [Etapas de Implementação](https://www.gov.br/antt/pt-br/assuntos/cargas/politica-nacional-de-pisos-minimos-de-frete/etapas-de-implementacao) e [notícia da atualização SUROC 22/2026](https://www.gov.br/antt/pt-br/assuntos/noticias-defeso-eleitoral/antt-atualiza-coeficientes-do-piso-minimo-do-frete-e-divulga-novo-preco-de-referencia-do-diesel). A página de etapas, atualizada em 08/10/2026, lista SUROC 22/2026 como reajuste de setembro; a notícia confirma publicação em 29/09, vigência em 30/09/2026 e diesel S10 de R$ 7,33/l. Nenhum ato posterior de alteração dos coeficientes apareceu nessas páginas na consulta de 19/10. Isso não é varredura exaustiva de todo DOU/ANTTLegis nem garante ausência de ato não indexado; o DOU direto teve falha de acesso documentada acima. A cobertura aplicada no PROA continua encerrando em 19/10/2026 e datas posteriores permanecem bloqueadas até nova revisão e importação.
