# PROA

Sistema de gestão de fretes desenvolvido para um Trabalho de Conclusão de Curso
(TCC). Centraliza o fluxo de Demanda → Bid → Propostas → Contratação → CT-es →
Fatura → Auditoria → Pendência, com experiências e permissões separadas para
Embarcador e Transportadora e um contexto administrativo.

## Situação atual

O repositório contém a documentação inicial. As pastas `frontend/` e `backend/`
estão vazias; a implementação da Fase 0 ainda não foi iniciada.

## Arquitetura e stack

| Camada | Tecnologia e responsabilidade |
| --- | --- |
| Frontend | React, TypeScript, Vite e React Router; interface e navegação |
| Backend | Python, FastAPI e Pydantic; API, regras de negócio e autorização |
| Persistência | PostgreSQL no Supabase; ORM e migrações a configurar na Fase 0 |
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
├── frontend/                  # reservado; ainda vazio
└── backend/                   # reservado; ainda vazio
```

## Referência visual

O design oficial é o [PROA — Protótipo Final TCC no Figma](https://www.figma.com/design/3sTAHtR8M4jTfuAKDDvKXa?node-id=145-5302).
Utilizar somente o fluxo V2 LIVE, começando pelo frame
`145:5302 — AUTH-01 — Login — LIVE`.

Cada tela exige consulta ao contexto, screenshot e assets pelo MCP do Figma,
seguida de implementação, execução e comparação visual. Os dados e ações devem
respeitar o perfil correto, mesmo quando houver inconsistências no protótipo.

## Execução local

Ainda não há aplicação executável, dependências instaláveis ou scripts de
inicialização no repositório. Os comandos abaixo serão documentados e validados
conforme cada projeto for criado; não há comandos de execução disponíveis hoje.

Na Fase 0, este guia será complementado com:

1. Versões de Node.js, gerenciador de pacotes e Python adotadas.
2. Instalação das dependências do frontend e do ambiente virtual do backend.
3. Configuração do Supabase e das variáveis descritas em `.env.example`.
4. Comandos de migração, inicialização da API e inicialização do frontend.
5. URLs locais, verificação de saúde, build, lint, tipagem e testes.

Arquivos `.env` e credenciais não devem ser versionados. Os futuros exemplos de
ambiente conterão apenas placeholders; credenciais privilegiadas do Supabase
ficarão exclusivamente no backend.

## Documentação

- [Regras de domínio](docs/DOMAIN.md)
- [Arquitetura técnica](docs/ARCHITECTURE.md)
- [Mapa e regras do Figma](docs/FIGMA.md)
- [Fases de implementação](docs/IMPLEMENTATION_PLAN.md)
- [Instruções de desenvolvimento](AGENTS.md)
