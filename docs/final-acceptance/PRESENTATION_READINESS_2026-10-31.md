# Validação para apresentação — 31/10/2026

## Entrega funcional

O embarcador pode abrir uma demanda com Bid publicado e usar **Contratar
diretamente**, também disponível na página de propostas recebidas. O formulário
lista as filiais ativas das transportadoras convidadas, reaproveita o volume,
a vigência e as condições de pagamento da demanda e permite informar o preço,
reajuste, justificativa e observações. Não é necessário entrar no perfil da
transportadora nem importar XML para criar ou ativar o contrato.

O contrato nasce como rascunho. A ativação continua explícita. A origem aparece
como **Contratação direta**, com autoria, data e condições preservadas. O registro
não simula uma proposta enviada pela transportadora nem um aceite eletrônico.
O Bid é encerrado para novos envios na mesma transação. Repetir a requisição não
cria outro contrato. Uma contratação existente impede uma segunda contratação.
O fluxo de seleção de propostas continua disponível e foi testado.

Os dois perfis consultam o contrato, respeitando empresa e filial. Somente o
embarcador autorizado pode gerar, ativar, editar a vigência em rascunho ou cancelar
conforme as regras existentes. A auditoria reconhece a origem direta e verifica
se os valores preservam as condições registradas.

## Como demonstrar

1. Entrar como embarcador e criar a demanda com os cadastros necessários.
2. Publicar o Bid, incluindo a transportadora desejada nos convites.
3. Abrir o detalhe da demanda e clicar em **Contratar diretamente**.
4. Escolher a filial, informar preço e justificativa e conferir as condições.
5. Clicar em **Gerar contrato em rascunho** e, no contrato, **Ativar contrato**.
6. Recarregar a página para demonstrar a persistência.
7. Entrar como transportadora e consultar **Contratos**.

A base de preço é a do Bid. Por tonelada exige volume em toneladas e calcula o
total com aritmética decimal. Por viagem preserva o valor por viagem; não presume
quantidade de viagens ou rateio financeiro. Datas de vigência vencidas são recusadas.

## Verificação executada

| Verificação | Resultado | Natureza da evidência |
|---|---|---|
| Suíte completa Python | 576 aprovados; 2 opcionais remotos ignorados | Banco SQLite isolado, identidades de teste e testes dos artefatos locais conforme cada módulo |
| Regressão final de auditorias e contratação | 26 aprovados | Executada após o ajuste da orientação da auditoria para contratação direta |
| Suíte completa Playwright | 153 aprovados | Testes de interface; há interceptações e integrações específicas, não uma avaliação com usuários reais |
| Fluxo novo de ponta a ponta | Aprovado | Navegador → FastAPI real em loopback → SQLite isolado; identidade de teste; nenhum XML necessário para contratar |
| Tela pequena e desktop | 390 e 1440 px, sem overflow horizontal | Capturas do novo fluxo; comparação visual com referência LIVE do Figma |
| Consultas com dados persistidos | 21/21 HTTP 200 | Transações somente leitura no PostgreSQL existente; perfil injetado no processo de teste, sem senha ou sessão real no navegador |
| Ruff, ESLint, TypeScript e build | Aprovados | Build mantém aviso não bloqueante de chunk acima de 500 kB |
| Readiness local | HTTP 200 | `http://127.0.0.1:5173/api/v1/ready` |
| Migração PostgreSQL | Aplicada: `20261031_0031` | Ensaio transacional com rollback antes da aplicação; 12 contratos preservados |

O primeiro comando da suíte Python foi executado fora de `backend/` e falhou na
coleta com `ModuleNotFoundError: No module named 'app'`. A execução foi corrigida
para o diretório do projeto Python e concluída. Esse comando inicial não foi
contabilizado como aprovado. Os dois avisos remanescentes de Python são de
obsolescência da integração Starlette/httpx/anyio, sem falha dos testes.

A migração acrescentou a origem da contratação e permitiu referências nulas à
proposta/seleção exclusivamente para origem direta. A restrição `ck_contract_source`
mantém essas referências obrigatórias na modalidade por seleção. Nenhum contrato
histórico foi convertido em contratação direta. O hash dos campos anteriores dos
12 contratos permaneceu `ee117d8c2387e721baa3a6f0a42295e3`, e RLS permaneceu ativo.

## Desempenho observado

Inteligência e prospecção passam a carregar quando suas telas são abertas. O
arquivo principal caiu de 768,14 para 537,78 kB. Considerando também os arquivos
JavaScript compartilhados pré-carregados pelo HTML gerado no build, o carregamento inicial caiu
de 982,68 para 898,54 kB (8,6%); compactado, de 268,36 para 247,51 kB (7,8%). Esses
valores vêm do build, não representam uma medição de tempo de navegação.

Nas 21 consultas com os dados persistidos, os tempos desta execução variaram de
0,004 a 1,755 s. Contratos usaram 3 SELECTs; faturas, 6; auditorias, 8. Exemplos:
faturas do embarcador 0,808 s, auditorias 0,582 s e oportunidades 1,495 s. A medição
foi local contra o banco hospedado e não é um SLA nem prova da latência de cada
usuário no endereço público. As otimizações anteriores de consultas continuam
preservadas.

O serviço `proa-api` está no plano **free** do Render, região Virginia. A
[documentação do Render](https://render.com/docs/free#spinning-down-on-idle),
consultada em 31/10/2026, informa suspensão após 15 minutos sem tráfego e
reinicialização de aproximadamente um minuto. Essa espera inicial não é eliminada
pela otimização da aplicação. Para a apresentação, abrir o sistema e consultar
`https://proa-api-8i3c.onrender.com/api/v1/ready` antes de iniciar. Não foi contratado
plano pago, configurado pagamento ou criado tráfego periódico artificial.

## Limites que permanecem

- A geração do contrato não exige XML. Importação de CT-e e aprovação de cobrança
  real continuam dependentes da evidência fiscal correspondente. O bloqueio de
  AUD-2026-000003 foi preservado; referência comercial COAGRIL não comprova município.
- Os registros de demonstração existentes não foram reclassificados como documentos
  fiscais. Não foram criadas viagens ou evidências fiscais artificiais no banco hospedado.
- A funcionalidade preditiva permanece limitada à pesquisa mensal real e à cobertura
  do artefato instalado; não se tornou previsão operacional validada por esta entrega.
- Avaliação acadêmica com participantes reais e disponibilidade contínua da
  hospedagem gratuita não são comprovadas pela aprovação dos testes.
- O documento Word não foi modificado nesta entrega de software.

## Reproduzir no macOS

Na raiz do repositório:

```zsh
cd backend
.venv/bin/pytest tests -q
.venv/bin/ruff check app tests/test_direct_contracts.py tests/direct_contract_demo_server.py alembic/versions/20261031_0031_direct_contracts.py
.venv/bin/alembic -c alembic.ini current
cd ../frontend
npm run lint
npm run build
npx playwright test
```

A API local já está configurada para recarregar mudanças e o Vite usa `/api/v1`
com proxy para `127.0.0.1:8000`. Para iniciar manualmente, em terminais separados:

```zsh
cd backend
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

```zsh
cd frontend
npm run dev -- --host 127.0.0.1
```

Não iniciar outro processo na mesma porta se o serviço existente já estiver ativo.
Em outra instalação, aplicar `alembic upgrade head` com a conexão configurada antes
de usar a versão nova. A migração preserva os registros existentes e não contém
reset ou limpeza do banco.

## Código e evidências

- `066985a`: contratação direta, API, regras, migração e testes.
- `01c6bc3`: carregamento sob demanda da Inteligência e prospecção.
- Evidências: `docs/validation/direct-contracts-20261031/verification.json` e capturas
  no mesmo diretório. Dados das capturas são fixtures identificadas no teste.
- Publicação e verificações HTTPS registradas em `publication.json`, no diretório
  de evidências. Nenhum token, senha ou variável privada está incluído.

## Publicação concluída

Frontend publicado em https://proalogistic.netlify.app e API publicada em
https://proa-api-8i3c.onrender.com, ambos com código do commit `01c6bc3`.
Netlify: deploy `6ae5f4179370fb3d8a096114`, estado `ready`.
Render: deploy `dep-dbiv85uq1p3s73a6eung`, estado `live`.

Após a publicação: login público HTTP 200, sem erros JavaScript de página;
rota protegida redirecionando visitante ao login; código novo e destino da API
presentes nos arquivos publicados; `/api/v1/health` e `/api/v1/ready` HTTP 200;
novo endpoint registrado no OpenAPI e recusando acesso sem autenticação com 401.
Não foi criada uma contratação fictícia no banco hospedado para comprovar o deploy.
