# Correção da busca de município no cadastro de armazéns

A busca anterior baixava o catálogo completo do IBGE ao primeiro uso de cada
processo/dia. Falhas ou lentidão nessa conexão externa impediam a seleção de
município e UF; as tentativas automáticas do frontend prolongavam a espera.
A disponibilidade do health check não exercitava essa integração.

A aplicação agora pesquisa em um snapshot oficial persistido: 5.571 municípios,
27 UFs. O arquivo original já estava disponível localmente, coletado em
23/10/2026 na API de Localidades do IBGE:
https://servicodados.ibge.gov.br/api/v1/localidades/municipios

SHA-256 original: `86ecdccdf97d72e7e5e46f0854cfcea8bacc28154cc1bc4ed0e6110e3a6c9c02`.
O gzip incluído em `backend/app/integrations/data` preserva os bytes originais;
metadados registram fonte, coleta, hash e contagem. Não se usa o recorte de 65
municípios do experimento CONAB para preencher cadastros.

O backend confere hash, códigos, UFs, unicidade e contagem antes de pesquisar;
o build Docker também carrega o catálogo e falha se ele não estiver íntegro.
As consultas permanecem autenticadas. A busca normaliza acentos e aceita filtro
por UF. Não há requisição externa ao IBGE no preenchimento dos formulários.
O campo não repete consultas com erro automaticamente e mantém a ação de tentar
novamente. O mesmo componente atende endereços, ANTT e prospecção.

Para atualizar o snapshot, a aquisição existente aceita a opção adicional
`--bundle-output`. Exemplo a partir de `backend`, usando destinos novos para
revisão antes de substituir a versão publicada:

```sh
.venv/bin/python -m app.ml.preprocessing.ibge_import \
  --output /tmp/proa-ibge-review/ibge_municipalities.json \
  --bundle-output /tmp/proa-ibge-review/bundle/ibge_municipalities.json.gz
```

A aquisição recusa sobrescrita e valida os registros. Atualizações do catálogo
exigem revisão e nova publicação, em vez de acontecer durante o uso do formulário.

Validação: 64 testes backend aprovados do catálogo real, integridade, importação, endpoint,
autenticação e health; 17 testes Playwright de preenchimento automático e
inteligência; Ruff, ESLint, TypeScript e build. O teste de endpoint usa o catálogo
real e autenticação substituída em ambiente isolado. Os testes de interface usam
fixtures e cobrem seleção manual de Blumenau/SC, preenchimento por CEP,
salvamento do payload correto e recuperação após HTTP 503. Não foram criados
armazéns no banco publicado nem usadas credenciais de usuários nessa validação.
