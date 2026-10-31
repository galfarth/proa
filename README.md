# PROA

Validação técnica atual: [relatório de 28/10/2026](docs/final-acceptance/RELATORIO_FINAL.md), [matriz de testes](docs/final-acceptance/MATRIZ_TESTES.md) e [evidências visuais](docs/final-acceptance/EVIDENCIAS.md). O relatório registra limites e a decisão de aceite integral.

> **Estado da auditoria final (19/10/2026):** o fluxo funcional demonstrado,
> o ciclo financeiro de desenvolvimento e o convite real foram validados. Isso
> não equivale a liberação para produção nem a dizer que todos os requisitos de
> qualquer rubrica acadêmica foram satisfeitos. O experimento preditivo não foi
> promovido; ANTT só calcula para cobertura normativa confirmada. Consulte
> [auditoria geral](docs/PROA_AUDITORIA_GERAL.md), [aceite acadêmico](docs/PROA_ACEITE_ACADEMICO.md),
> [pendências](docs/PROA_PENDENCIAS_FINAIS.md), [testes](docs/PROA_RELATORIO_DE_TESTES.md)
> e [guia de demonstração](docs/PROA_GUIA_DE_DEMONSTRACAO.md). Essas evidências
> datadas prevalecem sobre contadores e pendências dos registros históricos abaixo.
> A matriz dos objetivos específicos, requisitos RF/RN e implementação está em
> [TCC2_RASTREABILIDADE.md](docs/TCC2_RASTREABILIDADE.md).

Sistema de gestão de fretes desenvolvido para um Trabalho de Conclusão de Curso
(TCC). Centraliza o fluxo de Demanda → Bid → Propostas → Contratação → CT-es →
Fatura → Auditoria → Pendência, com experiências e permissões separadas para
Embarcador e Transportadora e um contexto administrativo.

## Situação atual

Fases 0, 1A, 1B e 1C implementadas. Login real com Supabase Auth, sessão
persistente e autorização pelo perfil consultado no FastAPI. Fase 2A: `/app` e
`/carrier` têm os dashboards oficiais com layout compartilhado, identidade real
e indicadores demonstrativos identificados. Demandas/oportunidades e propostas
já consultam a API. A Fase 2C implementa cadastros privados, contexto de
empresa/filial, seletores por ID, quick-create e integração com a cotação.
`/admin` e `/admin/vehicle-types` permitem manter unidades e tipos de veículo.
Fase 2C aprovada com fluxo SHIPPER → CARRIER → SHIPPER real; consulte o
[fechamento da Fase 2C](docs/validation/master-data/closure.md).
A migration `602f9ebde364` gera códigos internos automaticamente para cadastros
mestres e filiais; padrões e limites estão documentados no [domínio](docs/DOMAIN.md).
A Fase 2C.1 acrescenta [Smart Forms](docs/SMART_FORMS.md): CEP/CNPJ pelo FastAPI,
defaults de produto, rota assistida e proteção de escolhas manuais, sem migration.
[Evidências e limites dos dashboards](docs/validation/dashboard/README.md).
Recuperação de senha e ativação continuam demonstrações locais da Fase 1B.

Veja [autenticação e criação dos usuários de teste](docs/AUTH.md).
Dois usuários Auth foram criados manualmente e associados a SHIPPER/CARRIER;
o responsável informou a autenticação real como validada.

## Arquitetura e stack

| Camada | Tecnologia e responsabilidade |
| --- | --- |
| Frontend | React, TypeScript, Vite e React Router; interface e navegação |
| Backend | Python, FastAPI e Pydantic; API, regras de negócio e autorização |
| Persistência | PostgreSQL no Supabase; SQLAlchemy 2 e Alembic preparados |
| Autenticação | Supabase Auth; tokens validados e permissões aplicadas pela API |
| Arquivos | Supabase Storage; operações de domínio autorizadas pela API |
| Análise preditiva | Python, pandas e scikit-learn, isolados em `backend/app/ml/` |

O Supabase é a infraestrutura principal de banco, autenticação e storage.
O FastAPI continua sendo o backend da aplicação. Operações de domínio que
envolvam regras de negócio, autorização, auditoria ou consistência passam pela
API; o frontend não deve contornar essa camada com acesso direto ao Supabase.

Decisões de dados:

- Uma Demanda pode originar vários Bids; cada Bid pertence a uma única Demanda.
- Uma Fatura pode conter vários CT-es; cada CT-e pode estar sem fatura ou em
  apenas uma fatura ativa.
- A associação permanece em `invoice_ctes`, com `UNIQUE (cte_id)` e histórico
  de alterações preservado por auditoria.

## Estrutura do repositório

```text
.
├── .gitignore
├── AGENTS.md
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DOMAIN.md
│   ├── FIGMA.md
│   └── IMPLEMENTATION_PLAN.md
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/{ui,forms,tables,feedback}/
│   │   ├── features/, hooks/, layouts/, types/, utils/
│   │   ├── routes/
│   │   ├── services/api.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json / package-lock.json
│   ├── tsconfig*.json / eslint.config.js / vite.config.ts
│   └── .env.example
└── backend/
    ├── app/
    │   ├── api/{routes,dependencies}/
    │   ├── core/config.py
    │   ├── db/{base,session}.py
    │   ├── models/, schemas/, repositories/, services/, ml/
    │   └── main.py
    ├── tests/
    ├── alembic/versions/
    ├── alembic.ini / pyproject.toml
    ├── requirements.in / requirements.txt
    └── .env.example
```

## Referência visual

O design oficial é o [PROA — Protótipo Final TCC no Figma](https://www.figma.com/design/3sTAHtR8M4jTfuAKDDvKXa?node-id=145-5302).
Utilizar somente o fluxo V2 LIVE, começando pelo frame
`145:5302 — AUTH-01 — Login — LIVE`.

Cada tela exige consulta ao contexto, screenshot e assets pelo MCP do Figma,
seguida de implementação, execução e comparação visual. Os dados e ações devem
respeitar o perfil correto, mesmo quando houver inconsistências no protótipo.

## Execução local

Pré-requisitos: Node.js 24 (validado com 24.18.1 e npm 11.16.0) e Python 3.12
(validado com 3.12.13). O `.nvmrc` e o `.python-version` registram as versões-base.
As dependências resolvidas estão em `package-lock.json` e `requirements.txt`.

### Frontend

A partir da raiz:

```sh
cd frontend
npm install
npm run dev
```

Abrir `http://localhost:5173`. O Vite usa porta fixa e encaminha `/api` para
`http://127.0.0.1:8000` no desenvolvimento. O Login autentica no Supabase e consulta `/api/v1/auth/me`.
O cliente HTTP centralizado está preparado em `src/services/api.ts`.

```sh
npm run build
npm run lint
npm run typecheck
```

`npm ci` permite reinstalar exatamente o lockfile. Para configurar outro endereço
público da API, usar `VITE_API_BASE_URL` conforme `frontend/.env.example`.
O proxy do Vite só existe em desenvolvimento; na implantação será necessário
configurar um proxy equivalente ou a URL pública da API antes do build.

### Backend

A partir da raiz, com Python 3.12 disponível:

```sh
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Alternativa com `uv` (utilizada na preparação deste ambiente):

```sh
cd backend
uv python install 3.12
uv venv --python 3.12 .venv
uv pip sync requirements.txt --python .venv/bin/python
source .venv/bin/activate
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Em outro terminal:

```sh
curl http://127.0.0.1:8000/api/v1/health
```

Resposta HTTP 200: `{"status":"ok","service":"proa-api"}`.
Documentação interativa: `http://127.0.0.1:8000/docs`.
O health verifica somente se a API responde; não atesta disponibilidade do banco.

Para conferir também banco e artefato de inteligência, use
`curl http://127.0.0.1:8000/api/v1/ready`. Com o frontend aberto em
`http://localhost:5173`, o mesmo teste pelo proxy é
`curl http://localhost:5173/api/v1/ready`.
Mantenha `--reload` no desenvolvimento: um processo iniciado sem essa opção
continua executando o código antigo após atualizar o repositório, até reiniciar.

Com o ambiente virtual ativo, dentro de `backend/`:

```sh
python -m pytest -q
ruff check .
ruff format --check .
alembic heads
```

### Ambiente, banco e migrações

A API inicia sem `.env` e sem conexão externa. `backend/.env.example` documenta:

| Variável | Uso / padrão |
| --- | --- |
| `APP_ENV` | `development` |
| `APP_NAME` | `proa-api` (título da aplicação) |
| `API_V1_PREFIX` | `/api/v1` |
| `DATABASE_URL` | Vazia; necessária apenas para usar banco e migrações |
| `SUPABASE_URL` | URL do projeto usado para validar issuer/JWKS |
| `SUPABASE_PUBLISHABLE_KEY` | Chave pública; não usada para autorizar perfis |
| `CORS_ORIGINS` | Lista JSON de origens locais permitidas |

A configuração lê variáveis do processo e, quando fornecido pelo desenvolvedor,
`backend/.env`; valores vazios usam os padrões. Os ambientes locais existentes permanecem ignorados pelo Git.
Não versionar segredos nem inserir credenciais privilegiadas em `VITE_*`.

Para configurar PostgreSQL em outro ambiente, configurar `DATABASE_URL` com o formato
`postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require`.
URLs `postgresql://` e `postgres://` são normalizadas para psycopg 3.
Utilizar uma conexão direta ou compatível com sessão para as futuras migrações.

SQLAlchemy cria o engine sob demanda, com `pool_pre_ping`; cada sessão é fechada
após o uso e os serviços controlam transações/commits. As migrations até
`20260924_0004` incluem perfis, empresas/filiais/vínculos, Demandas, Bids,
propostas e Master Data. Não há `create_all` na inicialização da aplicação.

Após configurar uma conexão real e existirem migrações revisadas:

```sh
alembic current
alembic upgrade head
```

Ao criar os primeiros modelos, registrá-los no metadata importado por
`alembic/env.py`, gerar e revisar a migração antes de aplicá-la. Não executar
migrações automaticamente na inicialização da API.

O Supabase vinculado está em `20260924_0004`, igual ao head local, confirmado em 29/09/2026.
PostgreSQL e JWKS remoto foram verificados. Para provisionar novos usuários de
teste, siga [este guia](docs/AUTH.md), sem duplicar os perfis existentes.

Para atualizar as dependências Python deliberadamente, editar `requirements.in`
e regenerar o arquivo resolvido com `uv pip compile requirements.in --python
.venv/bin/python --output-file requirements.txt`, seguido de instalação e testes.

## Documentação

- [Regras de domínio](docs/DOMAIN.md)
- [Arquitetura técnica](docs/ARCHITECTURE.md)
- [Mapa e regras do Figma](docs/FIGMA.md)
- [Fases de implementação](docs/IMPLEMENTATION_PLAN.md)
- [Instruções de desenvolvimento](AGENTS.md)

A [Central de Inteligência](docs/PROA_INTELIGENCIA_PADRONIZACAO_ACEITE.md)
separa pesquisa histórica CONAB, experimento preditivo e Piso ANTT. Municípios
usam a API oficial do IBGE; o simulador ANTT exige enquadramento e confirmações,
exibe pedágio fora do piso e bloqueia datas sem versão normativa validada.
Previsões futuras permanecem indisponíveis enquanto os dados não as sustentarem.
