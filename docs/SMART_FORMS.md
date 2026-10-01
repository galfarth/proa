# Fase 2C.1 — Smart Forms / Autofill

Implementação incremental sobre a Fase 2C. Comparação/seleção de propostas,
contratação e regras ANTT não fazem parte desta entrega.

## Integrações e limites

O React consulta somente endpoints autenticados do FastAPI:

- `GET /api/v1/integrations/postal-code/{cep}`
- `GET /api/v1/integrations/cnpj/{cnpj}`

`app/integrations/` separa validação dos identificadores, adapters dos providers
e orquestração/cache. Os endpoints não gravam cadastros; salvar continua usando
os endpoints de domínio, com membership e escopo existentes. O backend aceita
apenas URLs fixas HTTPS, não repassa credenciais e não segue redirects externos.
Somente os campos permitidos são retornados; dados de sócios não são expostos.

| Consulta | Principal | Fallback | Cache de sucesso |
| --- | --- | --- | --- |
| CEP | BrasilAPI `/api/cep/v2/{cep}` | ViaCEP `/ws/{cep}/json/` | 24 horas |
| CNPJ | BrasilAPI `/api/cnpj/v1/{cnpj}` | Preenchimento manual | 1 hora |

CEP tenta ViaCEP após erro HTTP, timeout, resposta inválida ou não encontrado.
Retorna 404 somente se todos os providers confirmarem ausência; falha parcial
ou total retorna 503. Identificadores inválidos retornam 422 sem chamada externa.
CNPJ aceita máscara e valida os dois dígitos verificadores, inclusive formato
alfanumérico. A disponibilidade desse formato depende da base pública; falhas
não invalidam o cadastro manual. Dados parciais de CNPJ continuam utilizáveis.

HTTPX limita conexão a 1 segundo e demais operações de rede a 3 segundos por
provider, sem retries automáticos. HTTP 429 suspende novas chamadas ao provider
por `Retry-After` (segundos ou data HTTP), com mínimo de 60 segundos.
Há limites locais de 30 consultas/minuto por usuário e 60/minuto por provider.
Esses são limites conservadores do PROA, não quotas contratuais dos serviços.

Cache em memória limitado a 1.024 resultados por processo: sucesso conforme a
tabela, ausência por 60 segundos e indisponibilidade por 15 segundos. Consultas
simultâneas da mesma chave compartilham o resultado por exclusão mútua. Limites
e cache são por processo; antes de escalar para vários workers/instâncias,
centralizar esses controles. Não há Redis nem nova infraestrutura nesta fase.
A resposta HTTP é `no-store`; o cache de UI é em memória, por identidade,
com expiração e limpeza na troca de sessão/contexto, sem persistência local.

## Campos automáticos e sugestões

### CEP em Locais (formulário completo e quick-create)

Somente país BR e CEP completo de oito dígitos habilitam a consulta. Máscara
`00000-000` é aceita. Debounce de 400 ms evita chamadas durante a digitação.
Logradouro, bairro, cidade e UF retornados são preenchidos nos campos disponíveis.
O CEP informado é preservado; o endpoint devolve a representação normalizada.
Número e complemento nunca são inferidos por CEP. Código IBGE não é persistido.

Há loading, indicação discreta da origem do preenchimento e tentativa manual
após erro. Campos continuam editáveis. Valor já existente ou alterado manualmente
(inclusive apagado) não é substituído. Valores automáticos podem acompanhar uma
nova consulta, sem apagar campos para os quais o provider não trouxe dados.
Uma falha mantém todos os dados do formulário e permite salvar manualmente.

### CNPJ

O CNPJ completo e válido dispara consulta após debounce. Mostra razão social,
nome fantasia e endereço como **prévia**, antes de aplicar. O botão
“Aplicar sugestões aos campos disponíveis” preenche apenas campos não protegidos
por conteúdo pré-existente ou edição manual. Salvar cadastro continua sendo uma
ação separada de revisão/confirmação.

Na base atual, o formulário persistente com CNPJ/endereço é **Locais**. Nele,
nome fantasia (ou razão social) sugere `name`; CEP, logradouro, número,
complemento, bairro, cidade e UF usam os campos existentes. Razão social e nome
fantasia são apresentados separadamente na prévia e retornados como
`legal_name`/`trade_name` pela API. Não foram criadas colunas fictícias em Locais.
Os CRUDs de Empresas/Filiais ainda não existem: ao implementá-los, reutilizar a
integração e vincular esses dois campos aos atributos próprios de Company.
Esta fase não cria outro cadastro empresarial nem amplia permissões.

### Product defaults

Selecionar produto consulta `default_unit_id` e `default_packaging_id` quando
existentes e ativos. A unidade precisa ser suportada pela cotação (TON/KG/UNIT).
Sugestões preenchem campos disponíveis; escolhas manuais e valores de rascunhos
são preservados. Re-render e refresh de consulta não reaplicam defaults.
Uma nova seleção intencional de produto pode atualizar sugestões anteriores,
mas nunca substitui uma escolha manual. Falhas deixam seleção manual disponível.

### Route autofill

Selecionar uma rota preenche os IDs e nomes de origem/destino após validar os
locais ativos; distância cadastrada aparece em km quando existe. O valor não é
recalculado nem enviado como uma nova coluna da Demanda. Alterar um endpoint
para outro ID limpa a rota e mostra aviso discreto. Selecionar novamente o mesmo
local mantém a rota. Erro de consulta preserva os locais anteriores.

Consultas de endereço, defaults e rota são canceláveis; resposta de uma seleção
anterior não pode sobrescrever uma edição mais recente. Trocar contexto ou sair
do formulário cancela trabalho obsoleto.

## IDs, contexto e veículos

Empresa/filial ativas alimentam a Demanda e a Proposta sem repetir seleção.
O contexto é mostrado no formulário; o backend continua validando membership.
Os catálogos privados recebem a empresa ativa; catálogos globais permanecem
independentes de empresa. Quick-create preserva os campos da operação e retorna
uma FK real. Busca, loading, empty/error states, código + nome, teclado e histórico
inativo continuam nos comboboxes. Resultados da busca anterior ficam indisponíveis
enquanto o novo termo está em debounce/carregamento.

Novas propostas aceitam somente `vehicle_type_id` (opcional), nunca
`vehicle_type` escrito pelo cliente. O texto de apresentação é derivado pelo
backend do catálogo, mantendo as colunas históricas e os registros legados.
Demandas já exigem IDs nos campos cadastrados; nenhum texto substitui uma FK.

Catálogo inicial validado: CARRETA / Carreta e TRUCK / Truck, ativos no Supabase.
ADMIN mantém o catálogo; nomes equivalentes por caixa, acento, espaços ou
pontuação retornam 409, inclusive contra registros inativos. No PostgreSQL,
as gravações da API usam advisory lock transacional para evitar duplicação
concorrente. SQL administrativo fora da API deve respeitar a mesma política.
Nenhum registro histórico foi renomeado, fundido ou convertido automaticamente.

**Preparação ANTT:** o ID estável de VehicleType será a referência para futuras
configurações técnicas. Eixos, capacidade com unidade e configuração ANTT devem
ser associados em estrutura própria/versionada por `vehicle_type_id`; um nome
como “Carreta” sozinho não determina esses valores. Cardinalidade e campos
serão definidos na fase regulatória. Não há eixos, capacidades ou piso inventados,
e não foram acrescentadas colunas especulativas nesta fase.

## NCM e migrations

NCM foi avaliado e adiado: a operação atual não exige classificação fiscal,
e não há consumidor de `ncm_code`. Busca/descrição por código e persistência
opcional podem ser introduzidas juntas em um recorte posterior. Nenhum campo
obrigatório novo. IBGE também permanece sem persistência. Sem migration;
head local e Supabase continuam em `20260924_0004`.

## Fontes dos contratos públicos

- [BrasilAPI — CEP](https://github.com/BrasilAPI/BrasilAPI/blob/main/pages/docs/doc/cep.json)
- [BrasilAPI — CNPJ](https://github.com/BrasilAPI/BrasilAPI/blob/main/pages/docs/doc/cnpj.json)
- [ViaCEP — documentação](https://viacep.com.br/)
- [Receita Federal — dígitos verificadores do CNPJ](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj)

Providers são fontes auxiliares: o operador pode corrigir seus dados antes de
salvar. Nenhuma consulta externa é condição para gravar um endereço válido.
