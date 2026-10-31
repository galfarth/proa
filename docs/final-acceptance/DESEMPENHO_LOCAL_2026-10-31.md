# Desempenho e verificação local — 31/10/2026

O frontend local estava conectado a um processo FastAPI iniciado havia mais de
16 horas, sem recarga de código. Ele respondia ao health, mas retornava 404 na
prontidão implementada na versão atual. O processo foi reiniciado com o código
atual e `--reload`; frontend e API ficaram disponíveis em localhost:5173 e
127.0.0.1:8000. A prontidão também responde pelo proxy do frontend.

As listagens de CT-es, Faturas, Auditorias, Pendências e Transportadoras agora
carregam referências em lote para os registros da página autorizada. As consultas
de autorização, paginação, cálculos, evidências e snapshots foram preservadas.
Não foi introduzido cache compartilhado de dados entre usuários ou empresas.

## Medição com dados persistidos

FastAPI TestClient local, com perfis e vínculos persistidos e transações PostgreSQL
explicitamente somente de leitura. A dependência de identidade foi substituída
no aplicativo isolado: esta medição não testa o login real do usuário no navegador.
Não houve gravação no banco. Foram comparadas 21 consultas dos dois perfis;
todas retornaram HTTP 200 e respostas com SHA-256 idêntico antes/depois.

| Listagem / perfil | SELECTs antes → depois | Tempo antes → depois |
| --- | --- | --- |
| CT-es / Embarcador | 23 → 4 | 0,740 → 0,193 s |
| CT-es / Transportadora | 23 → 4 | 0,757 → 0,200 s |
| Faturas / Embarcador | 45 → 6 | 1,311 → 0,252 s |
| Faturas / Transportadora | 57 → 6 | 1,626 → 0,246 s |
| Auditorias / Embarcador | 48 → 8 | 1,525 → 0,313 s |
| Pendências / Embarcador | 36 → 8 | 1,076 → 0,332 s |
| Pendências / Transportadora | 31 → 8 | 0,895 → 0,297 s |
| Transportadoras / Embarcador | 24 → 5 | 0,729 → 0,234 s |

Tempos de uma comparação local com banco remoto; variam conforme conexão e carga,
não representam garantia de latência pública ou tempo total de renderização.
Também responderam corretamente Dashboard, Contratos, Demandas, Oportunidades,
Minhas propostas, Empresa, Prospecção, Armazéns, catálogo do modelo e tabela ANTT.

## Regressão reproduzível

`backend/tests/test_financial_listing_performance.py` cria dados sintéticos em
SQLite isolado. Compara páginas pequenas e grandes, exige consultas limitadas,
igualdade entre lista e detalhe, preservação do histórico de auditorias e
isolamento entre empresas dos dois perfis. Executar a partir de `backend/`:

```sh
.venv/bin/pytest -q tests/test_financial_listing_performance.py
.venv/bin/pytest -q
.venv/bin/ruff check app tests/test_financial_listing_performance.py
```

Na pasta `frontend/`: `npm run test:e2e`, `npm run lint`, `npm run build`
(inclui TypeScript). Os fluxos de navegador usam fixtures de autenticação e de
negócio, além dos testes específicos com API local e coeficientes ANTT reais;
não constituem homologação de todos os fluxos com a sessão real do usuário.

Resultado final: **551 testes backend aprovados, 2 testes remotos opt-in não
executados; 144 testes de navegador aprovados**. Ruff, ESLint, TypeScript e build
aprovados. Permanecem os avisos de depreciação do TestClient e o aviso de bundle
JavaScript acima de 500 kB; nenhum impediu os testes ou a compilação.

Pendências que esta otimização não resolve: a divergência fiscal de demonstração
continua exigindo XML original e associação documental comprovada; a estimativa
CONAB continua no nível de pesquisa mensal, sem validação de viagens realizadas.
O tempo de rede até o banco remoto continua compondo a latência local.
