# Instalação e demonstração

Use Node 24 e Python 3.12. Configuração de variáveis em `backend/.env.example` e `frontend/.env.example`; preencher arquivos locais ignorados conforme `docs/AUTH.md` e README principal. Não colocar chave administrativa no frontend.

## Inicialização

Backend, a partir de `backend/`:

```sh
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/alembic upgrade head
.venv/bin/alembic check
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Confira o nome do arquivo de dependências no checkout (há dependências de desenvolvimento separadas). O proxy Vite padrão aponta para a porta 8000; ao iniciar somente na 8001, configure `VITE_API_BASE_URL=http://127.0.0.1:8001/api/v1` conforme o cliente HTTP ou ajuste o proxy local antes de abrir a interface. O runner real usa 8001 explicitamente. A conexão deve apontar a desenvolvimento, nunca produção para seed/testes. O frontend deve usar a API local correspondente nas variáveis/proxy.

Frontend, a partir de `frontend/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

## Dados de demonstração controlados

No projeto de desenvolvimento autorizado, com credencial administrativa apenas no backend:

```sh
# backend/
.venv/bin/python -m scripts.prepare_final_demo
# frontend/
node scripts/validate-final-live.mjs
```

O preparador é restrito a `development` e ao projeto de desenvolvimento autorizado no código. Cria apenas contas/organizações fictícias novas, sem enviar e-mails. Credenciais/checkpoints ficam em `.tmp/final-demo-private.json` com modo 0600 e fora do Git. Consulte esse arquivo local com cuidado para entrar nas contas; não o projete/anexe. Preserve o checkpoint para reexecutar sem duplicar as contas. Não reutilize essas contas fora do ambiente de desenvolvimento.

O runner usa login normal e API real em 8001. Cria catálogos, fluxo comercial, XMLs sintéticos e faturas de teste. Não executa pagamento, emissão fiscal ou deploy. Uma tentativa inicial com preço de entrada incorreto deixou dados fictícios adicionais bloqueados; os IDs do roteiro atual estão no manifesto de evidências.

## Verificações

```sh
# backend/
.venv/bin/ruff check app tests
.venv/bin/pytest -q
PROA_TEST_REMOTE=1 .venv/bin/pytest tests/test_database_access.py tests/test_remote_quotation.py -q --tb=no
# frontend/
npm run lint
npm run typecheck
npm run build
npm run test:e2e
node scripts/validate-antt-official.mjs
```

O teste remoto exige preparação das contas fictícias e usa transação com rollback; revisão de privilégios é somente leitura. Dados CONAB/IBGE/proveniência precisam estar disponíveis conforme documentação ML. Não criar um `current.json` de modelo operacional a partir do experimento exploratório.

Uma implantação pública, domínio, SMTP e replay completo em banco vazio não foram homologados nesta rodada. Não interpretar este guia como comprovação desses passos externos.
