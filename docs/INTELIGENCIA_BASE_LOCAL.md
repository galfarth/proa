# Base historica CONAB: restauracao e validacao

O laboratorio utiliza o CSV revisado `backend/app/ml/data/raw/fretes_historicos.csv` e o catalogo IBGE `backend/app/ml/data/raw/ibge_municipalities.json`. Estes arquivos sao locais e ignorados pelo Git. A evidencia em `docs/validation/final-acceptance-2026-10-19/conab-source-review.json` contem o hash do CSV revisado, documentos oficiais e amostras verificadas; nao substitui as observacoes.

Para restaurar o experimento existente, obtenha os dois arquivos originais da pessoa ou ambiente que realizou a revisao e coloque-os nesses caminhos. O CSV deve corresponder exatamente ao hash da evidencia. O catalogo deve conter os municipios e UFs no formato JSON da API do IBGE. O carregamento valida colunas, valores, municipios, duplicatas e URLs oficiais; uma base diferente necessita revisao de procedencia propria, nao edite o hash para contornar a verificacao.

Para executar o treinamento retrospectivo, a partir de `backend`:

```powershell
.venv/Scripts/python.exe -m app.ml.training.conab_exploration --dataset app/ml/data/raw/fretes_historicos.csv --municipalities app/ml/data/raw/ibge_municipalities.json --evidence ../docs/validation/final-acceptance-2026-10-19/conab-source-review.json --output app/ml/artifacts/experimento-revisado
```

A pasta de saida deve ser nova. O experimento grava modelos, metricas e previsoes de teste sem promover previsao operacional. A pesquisa mensal nao informa produto, embalagem, volume, veiculo ou eixos e nao possui horario de publicacao; por isso nao sustenta previsoes operacionais nem backtesting em tempo real.

## Catalogo IBGE oficial

Para obter um catalogo novo, a partir de `backend`, execute ` .venv/Scripts/python.exe -m app.ml.preprocessing.ibge_import --output app/ml/data/raw/ibge_municipalities.json`. O importador valida codigos, UFs e duplicidades, registra fonte, data e hash em arquivo adjacente e nao sobrescreve o catalogo existente. A recuperacao do CSV revisado continua independente.
