# Fase 2C.1 — Smart Forms / Autofill

## Atualização de 29/10/2026 — preenchimento automático em todos os cadastros compatíveis

Por solicitação expressa do usuário, CNPJ passa a preencher os campos disponíveis automaticamente, sem botão “Aplicar”. Salvar continua sendo uma ação separada. Esta atualização substitui a antiga exigência de aplicação manual das sugestões.

| Entrada ou vínculo | Campos preenchidos ou derivados | Limite |
|---|---|---|
| CNPJ em Empresa ADMIN | Razão social e nome de exibição/fantasia | Nome de exibição usa razão social quando a fonte não informa fantasia; tipo, permissões e ativação não são deduzidos do CNPJ |
| CNPJ em Filial ADMIN | Nome, cidade e UF | Campos existentes/editados são preservados |
| CNPJ em Locais e cadastro rápido | Nome de exibição, CEP, endereço disponível e telefone público | Não inventa responsável ou coordenadas; endereço não se mistura com outro CEP já informado |
| CNPJ em Minha empresa CARRIER | Endereço, telefone e e-mail público disponíveis | Identificação jurídica continua restrita à Administração; contato responsável não vem de nomes de sócios |
| CNPJ em parceiro operacional | Nome de exibição, razão social e fantasia efetivamente retornada | Papéis e confirmação de identidade permanecem explícitos; consulta não confirma destino fiscal |
| CEP em Locais, Minha empresa, endereços operacionais e armazéns | Logradouro, bairro, cidade e UF | CEP não fornece número ou complemento; estes vêm de edição manual ou do endereço CNPJ correspondente |
| Cidade/UF obtidas por CEP nos cadastros operacionais | Município/UF e código IBGE quando o schema prevê esse campo | Somente correspondência exata normalizada e única na UF; sem selecionar nomes parecidos ou município de outro estado |
| Origem/destino de uma rota nova | Nome de exibição da rota | Distância não é calculada ou presumida |
| Rota selecionada em demanda ou inteligência | Locais/municípios e distância já cadastrada quando disponível | Endpoints incompatíveis invalidam o vínculo; não há distância rodoviária inventada |
| Produto na demanda | Unidade e embalagem padrão ativas; embalagem única compatível quando não existe escolha manual | Múltiplas alternativas pedem seleção; densidade não é presumida |
| Veículo exigido na oportunidade | Tipo da proposta, por ID, se já declarado e ativo na transportadora | Não deriva disponibilidade, quantidade de viagens ou eixos pelo nome do veículo; escolha manual prevalece |
| Empresa/filial, proposta aceita, XML, CT-es da cobrança e item de auditoria | Contexto autorizado, contrato, campos fiscais presentes, total documental e referências da pendência conforme os fluxos existentes | Associações ambíguas, aprovação de auditoria e decisões comerciais exigem revisão |

Valores existentes e edições manuais, inclusive apagar um campo, prevalecem. Trocar ou invalidar CNPJ/CEP remove somente sugestões automáticas do identificador anterior. Respostas atrasadas são ignoradas/canceladas. Ao mudar CEP, número/complemento automáticos do endereço CNPJ antigo são retirados; identificação empresarial e dados manuais permanecem.

O formulário operacional agora confirma descarte e é reiniciado na troca de empresa, evitando carregar sugestões de um contexto anterior. Nenhuma consulta salva, confirma identidade fiscal, aprova fatura ou reescreve contrato/análise histórica automaticamente.

Telefone e e-mail corporativos são opcionais e vêm apenas dos campos públicos `ddd_telefone_1` e `email` documentados pela [BrasilAPI](https://github.com/BrasilAPI/BrasilAPI/blob/main/pages/docs/doc/cnpj.json). Contatos ausentes/inválidos não impedem obter nomes/endereço. A lista permitida continua excluindo QSA e dados de sócios. IBGE é resolvido pelo endpoint autenticado existente, filtrado pela UF.

Os demais campos sem fonte suficiente continuam editáveis: valores comerciais, vencimento sem evento-base, disponibilidade de frota, contatos responsáveis, coordenadas, número de endereço não informado, densidade, enquadramento ANTT e associação fiscal incerta. Autopreencher não cria esses fatos.

### Verificação desta atualização

- Backend completo: 522 testes aprovados e dois opt-in pulados; suíte de integrações públicas: 27 aprovados. HTTP público é simulado nos testes automatizados.
- Frontend completo: 130 testes aprovados; regressões específicas de preenchimento/frota: 17 aprovadas (incluídas no total, sem somar novamente). Logs locais em `.tmp/autofill-frontend-final.txt`, `.tmp/autofill-backend-full.txt` e `.tmp/autofill-final-regressions.txt`.
- Consultas reais adicionais, sem dados internos: CEP público 01001000 e exemplo CNPJ publicado na documentação da BrasilAPI responderam com sucesso em 29/10. A consulta CNPJ trouxe telefone, sem e-mail; nenhum contato ausente foi fabricado. Valores de contato não foram publicados como evidência.
- Consulta real ao cadastro IBGE confirmou uma única correspondência São Paulo/SP, código 3550308. Os testes negativos recusam outra UF e nomes apenas parecidos.
- Regressões de interface verificam CNPJ/CEP válidos, falha externa, troca de identificador, resposta atrasada, campos manuais vazios, ausência de gravação automática, payloads compatíveis, IBGE por nome/UF exatos, nome de rota e tipo de veículo declarado. Limpar o vínculo de frota remove um veículo derivado que não consta na declaração da empresa.
- Lint, TypeScript e build aprovados; permanece o aviso preexistente de chunk acima de 500 kB. Capturas de viewport conferidas em 1440 e 390 px, em [autofill-20261029](validation/autofill-20261029/).
- API local reiniciada com os novos campos opcionais. Nenhum cadastro operacional existente, contrato ou auditoria foi atualizado automaticamente por esta implementação.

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
nome fantasia e endereço e preenche automaticamente campos não protegidos por
conteúdo pré-existente ou edição manual. Salvar cadastro continua sendo uma
ação separada de revisão/confirmação.

Na base atual, o formulário persistente com CNPJ/endereço é **Locais**. Nele,
nome fantasia (ou razão social) sugere `name`; CEP, logradouro, número,
complemento, bairro, cidade e UF usam os campos existentes. Razão social e nome
fantasia são apresentados separadamente na prévia e retornados como
`legal_name`/`trade_name` pela API. Não foram criadas colunas fictícias em Locais.
Empresas/Filiais e parceiros operacionais reutilizam a mesma integração nos
campos previstos por seus próprios contratos de API, conforme a atualização de
29/10 acima. Não são ampliadas permissões para editar identificação jurídica.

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
