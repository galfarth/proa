# Inteligência — implementação em 08/10/2026

## Piso ANTT

Fonte exclusiva: ANTTlegis, Portaria SUROC nº 22 de 28/09/2026.
Vigência 30/09/2026; diesel S10 de referência R$ 7,33/l.
`backend/app/domain/antt/coefficients/2026-09-30.json` guarda URL oficial,
hash do HTML e 272 combinações publicadas nas tabelas A/B/C/D.
A página oficial repete D; conferiu-se igualdade antes de remover a duplicação.
Células vazias não são zero e são rejeitadas. Nenhum coeficiente é obtido de IA.

`POST /intelligence/antt/calculate` usa Decimal, exige tabela/carga/eixos,
data, distância, veículo e confirmação. Retorna CCD, CC, memória, total,
fonte e vigência. `GET /intelligence/antt/coefficients` alimenta os selects.
O resultado não inclui automaticamente pedágio/outras parcelas nem prevê mercado.
A distância é rodoviária confirmada; nunca calculada em linha reta.
Os coeficientes estão versionados, não existe atualização silenciosa online.

## Preparação preditiva

Arquivo oficial: `backend/app/ml/data/raw/fretes_historicos.csv`.
Não foi criado dataset de treinamento de demonstração. Dados e artefatos ficam
fora do Git. O treinamento é local: `python -m app.ml.training.train` no backend.

Schema em `app/ml/schemas/dataset.py`: campos exigidos pelo TCC, valores finitos
positivos, eixos inteiros, UF, datas e coerência total/volume/preço-t (1% ou R$0,02).
CSV usa nomes ingleses, data ISO e ponto decimal. Linhas inválidas são registradas
por número; duplicatas exatas são removidas. Não se preenche target ausente.

Split temporal por datas distintas 60/20/20; nenhuma data atravessa partições.
Mínimo técnico inicial de 30 registros, 10 datas e duas observações por partição;
esses mínimos apenas permitem executar o protocolo e não garantem validade
estatística. Escalas e codificação categórica ajustadas exclusivamente em TRAIN.
Features não incluem frete total, identidade da transportadora ou target derivado.
Preço diesel e SIFRECA são opcionais no schema, mas não entram sem revisão de sua
disponibilidade histórica no instante da previsão (prevenção de vazamento).

Candidatos: baseline mediana, Regressão Linear Múltipla, SVR e MLP.
Seleção por menor MAE de VALIDATION, desempate RMSE. TEST é posterior e usado
somente para relatório final MAE/RMSE/MAPE percentual/R² de todos os candidatos.
Nenhum vencedor é escolhido antes do treino. Hyperparâmetros iniciais explícitos
no código; comparação final e ajustes metodológicos dependem do histórico real.

Artefato imutável por versão, model card, hash CSV, contagens, períodos, features,
métricas, versão sklearn e data UTC. Manifesto só muda após gravar ambos arquivos.
Apenas artefatos locais confiáveis podem ser carregados; não há upload de pickle.

`GET /intelligence/predictions/status`, `POST /intelligence/predictions`:
MODEL_NOT_TRAINED sem artefato; INSUFFICIENT_DATA fora do domínio observado;
READY quando existe modelo e consulta válida. Confiança/intervalo não calibrados
ficam ausentes, sem inventar faixas ou percentuais. Referência de mercado e Piso
ANTT ficam separados da previsão PROA.

## Próximos blocos obrigatórios

Prospecção, Chatbot, Empresa CARRIER, administração essencial, agregados finais
e E2E integral continuam no escopo. Ausência do dataset só condiciona treino e
avaliação final, não bloqueia os demais blocos. Não declarar PROA concluído.

## Prospecção e Chatbot

`GET /prospecting` filtra histórico autorizado; origem/destino, produto, veículo,
capacidade histórica, UF textual e disponibilidade registrada. Não presume
cobertura cadastrada nem capacidade atual. `POST /bids/{id}/invitations` persiste
convite idempotente em `bid_carriers`, com autorização e prazo no backend.

`POST /chat/messages` exige empresa/filial, valida membership e interpreta intents
fixos. Reutiliza listagens autorizadas, nunca aceita SQL. Suporta os dez intents
mínimos, exemplos e desconhecimento explícito. Histórico em memória da sessão.
Frame 145:7607 contém conteúdo de Pendência com nome Chatbot: a implementação
preserva composição de conversa/painel lateral e remove ações de resolver
Pendência que não correspondem ao módulo. Não fabrica IA/score/OTIF.

Empresa CARRIER mantém cobertura por UF e veículos por ID. Prospecção combina
esses dados comerciais declarados com histórico autorizado da filial. Sem
histórico, não inventa capacidade nem número de operações; filtros de rota,
produto, capacidade e disponibilidade exigem evidência operacional existente.

## Assistente opcional OpenAI — 13/10/2026 (em validação)

O modo padrão consulta serviços locais autorizados. Para dúvidas não reconhecidas,
a opção explícita “Usar OpenAI” envia somente a mensagem atual à Responses API;
nenhum registro empresarial, identificador de contexto ou histórico é anexado.
Consultas operacionais reconhecidas permanecem locais mesmo com a opção marcada.
O modelo não recebe ferramentas de mutação nem acesso SQL. A resposta externa é
identificada como orientação da IA, sujeita a revisão humana.

Configuração backend: OPENAI_API_KEY, OPENAI_MODEL, OPENAI_MAX_OUTPUT_TOKENS (600),
OPENAI_TIMEOUT_SECONDS (7), OPENAI_REQUESTS_PER_MINUTE (5 por usuário) e
OPENAI_DAILY_REQUEST_LIMIT (100). Chave/modelo ausentes desativam a integração.
Mensagem limitada a 1500 caracteres; sem retry automático pago. Logs não incluem
prompt, resposta, identificadores, chaves ou detalhes de erro do provedor.

Limites em memória são por processo e reiniciam com o servidor: múltiplos workers
exigem contador compartilhado e limites de gasto configurados no projeto OpenAI.
Limites de chamadas/tokens não equivalem a teto monetário. Histórico do navegador
restrito às últimas 30 interações, sem persistência; troca de contexto o limpa.
`store:false` desabilita recuperação da resposta pela API, sem prometer retenção
zero pelo provedor. Testes simulam respostas; validação externa depende de chave
e modelo autorizados. Referência oficial consultada:
[Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses).

## Configuração externa — 16/10/2026

Chave instalada somente no `.env` local, ignorado pelo Git. Autenticação real
confirmada em `/v1/models` (HTTP 200). Modelo local: `gpt-6-luna`, presente na
lista da conta, com `OPENAI_REASONING_EFFORT=none` para orientação breve.
O parâmetro de esforço é opcional; modelos sem suporte podem deixá-lo vazio.
Fonte: https://developers.openai.com/api/docs/models/gpt-6-luna.

A chamada real de geração retornou HTTP 429, código `credit_balance_exhausted`.
Portanto, a geração externa **não está validada**: depende de saldo no projeto
OpenAI. Não foram enviados dados operacionais, documentos ou histórico. O
chatbot local permanece disponível. Nenhuma recarga automática foi configurada.
