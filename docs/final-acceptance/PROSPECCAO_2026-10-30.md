# Prospecção de transportadoras — entrega em 30/10/2026

Implementada revisão funcional da busca e da interface. Referência visual consultada: Figma LIVE `145:7502`, arquivo `3sTAHtR8M4jTfuAKDDvKXa`. Mantidos componentes, cores, tipografia e navegação do PROA. O redesenho solicitado organiza operação → busca → evidências e convite. Não reproduz os indicadores ilustrativos de OTIF, homologação, aderência ou economia do protótipo.

## Entregue

- Selecionar uma demanda preenche automaticamente critérios disponíveis e aplica a busca. Origem/UF usam o cadastro vinculado ou a UF explicitamente presente na referência. Sem dedução de município por nome comercial. O único Bid elegível é selecionado; havendo mais de um, a escolha é explícita. Bids OPEN vencidos ficam fora da seleção.
- Capacidade mínima por veículo vem desse campo específico da demanda; não utiliza o volume total. Falha de leitura não aplica dados parciais. Requisições antigas são canceladas ao trocar operação ou editar critérios.
- Busca por nome, CNPJ normalizado ou RNTRC; UF, município, produto, veículo, capacidade, data e histórico exclusivo da filial. Filtros avançados recolhíveis. A busca de operações pode ser refinada por código/rota; o limite de 100 resultados é informado.
- Corrigida a combinação UF + veículo + capacidade + disponibilidade nas declarações comerciais. Capacidade e período comprovados precisam pertencer à mesma declaração. Registros com incompatibilidade conhecida não são combinados para inventar um atendimento.
- A opção explícita `include_unconfirmed=true` inclui capacidade/período ainda desconhecidos como potenciais, identificando os critérios não confirmados. O modo estrito da API é preservado por padrão. Cobertura por UF não comprova município/rota; produto sem histórico correspondente permanece não confirmado. Nenhuma disponibilidade é criada.
- Cobertura de teste é ignorada na prospecção e no diretório público. Os campos de desenvolvimento foram preservados no banco. Não houve migração nem alteração de registros hospedados.
- Resultados identificam razão social/CNPJ disponíveis, sede, RNTRC cadastrado, cobertura declarada, capacidade declarada, histórico da filial e evidências. Detalhes em diálogo acessível; cards no celular, tabela no desktop; paginação e comparação das selecionadas.
- Edição de critérios invalida a seleção e desabilita convites até a próxima busca. Convites usam o Bid revisado na confirmação e o endpoint autenticado existente. Sucessos e falhas são apresentados individualmente; falhas continuam selecionadas. Convite persistido no PROA, idempotente, sem envio de e-mail ou outra mensagem externa. Cadastro de demonstração permanece impedido de receber convites.
- Contrato de resposta validado por Pydantic. Preservados autorização por perfil e isolamento empresa/filial. A busca não retorna preços, notas de negociação ou histórico de outros embarcadores.

## Evidência atual da base

Consulta somente de leitura: 23 cadastros CARRIER ativos no PROA, um com cobertura comercial declarada, 22 com cobertura de desenvolvimento e duas capacidades ativas, nenhuma com período completo de disponibilidade. Esses números não comprovam situação atual do RNTRC. Não foram criados cadastros ou atributos para melhorar os resultados.

O serviço foi exercitado com registros hospedados, usando perfil e vínculo persistidos, sem fazer login HTTP ou gravar dados: busca geral com 23 resultados; SC → MT com um resultado por cobertura declarada; SC → MT, 30 t e 15/11/2026 com uma potencial parceira e disponibilidade sinalizada como não confirmada. Testes de autenticação HTTP e isolamento executados separadamente no banco de testes. Agregados e limites em [live-service-check.json](../validation/prospecting-20261030/live-service-check.json).

O RNTRC importado permanece um snapshot de setembro de 2026. Não é consulta cadastral em tempo real nem homologação; situação atual, cobertura, documentos e capacidade precisam ser confirmados antes de contratar.

## Verificação

- Backend completo: **534 aprovados, 2 ignorados** (PostgreSQL opt-in). Inclui combinação de critérios, datas fora do período, ausência de disponibilidade, capacidade insuficiente, rejeição de mistura entre declarações, CNPJ/RNTRC, cobertura de teste, isolamento e convite idempotente.
- Frontend completo: **133 aprovados**. Inclui preenchimento pela demanda, evidências, erro/repetição, convites parciais, invalidação e responsividade; também a integração ANTT com coeficientes oficiais reais e o artefato CONAB persistido.
- Ruff, ESLint, TypeScript e build aprovados. Permanecem avisos de dependências de teste e bundle acima de 500 kB; não são falhas de compilação.
- Capturas em 1440, 1024, 768 e 390 px: [pasta de evidências](../validation/prospecting-20261030/). Capturas são limitadas ao viewport, com empresas e respostas de teste identificadas como fixtures. Não são comprovação fiscal ou cadastral das empresas reais.

## Executar no macOS

Na raiz do projeto, em terminais separados:

```sh
backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

```sh
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Acessar com perfil Embarcador em `http://127.0.0.1:5173/app/intelligence/prospecting`, escolher empresa/filial, selecionar demanda ou buscar livremente e abrir **Ver evidências**. Para testar convites reais, usar somente o Bid e as transportadoras pretendidas; o botão de confirmação grava o convite.

```sh
cd backend
.venv/bin/pytest -q
```

```sh
cd frontend
npm run lint
npm run build
npm run test:e2e
```

## Pendências concretas

1. **Hospedagem**: Netlify ainda responde `UNAUTHORIZED`: “This app connection requires reauthentication. Reconnect the app and try again.” Reconectar a integração é indispensável para publicar. O backend Python também precisa de URL HTTPS pública para o frontend hospedado; `localhost` não atende usuários remotos. Configuração e bloqueio de build já estão em `netlify.toml` e na documentação de deploy. Nenhum deploy foi declarado concluído.
2. **Qualidade cadastral**: coletar cobertura comercial e períodos de disponibilidade reais das transportadoras. A interface funciona com os dados existentes e mostra as ausências; não há consulta RNTRC em tempo real ou comprovação de homologação.
3. **Auditoria fiscal já identificada**: o CT-e `DEMO-BID-2026-000007-10` continua sendo evidência de demonstração, sem XML fiscal original correspondente. Nome COAGRIL não comprova município/destino fiscal. Preservar o bloqueio e o histórico até documentação válida e nova auditoria; não foi regularizado artificialmente nesta entrega.
4. **Objetivo preditivo operacional**: a estimativa mensal CONAB entregue anteriormente continua sendo pesquisa por rota/competência. Não equivale a previsão validada de viagens realizadas; ainda exige histórico operacional real e validação correspondente.

A correção ANTT de cotações futuras foi publicada no commit `572ce8e`. Não altera coeficientes, não prorroga validade regulatória e preserva o aviso de revalidação. Ver [validação ANTT](VALIDACAO_ANTT.md).
