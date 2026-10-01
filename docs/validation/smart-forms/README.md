# Validação — Fase 2C.1

Data: 30/09/2026. Smart Forms implementados; comparação e seleção não iniciadas.
Contratos, campos e limites estão em [SMART_FORMS.md](../../SMART_FORMS.md).

## Verificações

| Verificação | Resultado |
| --- | --- |
| Frontend build (TypeScript/Vite) | Aprovado |
| ESLint | Aprovado |
| Playwright completo, Chrome, um worker | 59 aprovados, 2,1 min, saída 0 |
| pytest completo | 78 aprovados; 1 remoto opt-in ignorado |
| Ruff check / format | Aprovados; 55 arquivos formatados |
| Alembic e catálogo inicial no Supabase | `20260924_0004`; CARRETA/TRUCK ativos, sem duplicatas de grafia |
| Migration | Nenhuma necessária/criada/aplicada |
| Consulta pública avulsa de CEP, fora da suíte | BrasilAPI retornou 01001000, São Paulo/SP |

Backend: validação CEP/CNPJ, checksum numérico e alfanumérico, ausência,
indisponibilidade, fallback, payload inválido, resposta parcial, cache/expiração,
concorrência da mesma consulta, cooldown/rate limits, autenticação obrigatória,
rejeição de veículo livre e duplicatas de grafia. HTTP público é simulado por
MockTransport; o teste opt-in remoto permanece separado e ignorado por padrão.

Frontend: 12 testes novos, cobrindo loading, CEP incompleto, consulta válida,
não encontrado, falha, salvamento manual, edição/limpeza manual protegidas,
cache, descarte de resposta obsoleta, CNPJ inválido, prévia/aplicação revisável,
offline, produto/defaults, catálogo inativo, rota/distância/invalidação/falha,
resposta atrasada e quick-create sem perda de volume/contexto, além de teclado.
Os 47 testes anteriores também passaram, incluindo SHIPPER Demanda → Bid,
CARRIER Oportunidade → Proposta, filtros, Master Data, ADMIN, Auth e dashboards.

Os testes de navegador usam Auth/API simuladas, inclusive `auth-real.spec.ts`.
Não foi repetido o login operacional com contas reais nesta fase; a evidência
real da Fase 2C permanece preservada. A consulta pública avulsa de CEP e a leitura
do banco não substituem um novo teste operacional completo com contas reais.
A suíte automatizada não depende da internet para consultar CEP/CNPJ.

Duas depreciações preexistentes de TestClient/AnyIO permanecem, sem falhas.
Na criação dos novos testes foram corrigidos seletores com asterisco de campo
obrigatório, espera pela conclusão do login e observação do loading. Uma rodada
preliminar foi interrompida para corrigir esses testes; somente a execução final
completa e encerrada com saída 0 sustenta a aprovação acima.

## Visual e assets

Consultado contexto + screenshot do frame LIVE `145:5677` via Figma MCP, arquivo
oficial `3sTAHtR8M4jTfuAKDDvKXa`, skill figma-design-to-code. Mantidos componentes,
assets locais e tokens do PROA. Não foram acrescentados ícones ou imagens.
Formulário de Locais não tem frame próprio: segue o drawer e os campos existentes.

Capturas inspecionadas:

- [CEP desktop](cep-desktop.png): valor manual protegido, campos editáveis e origem do autofill.
- [CNPJ mobile](cnpj-mobile.png): prévia, aplicação explícita e dados preservados, sem overflow horizontal.
- [Rota desktop](route-desktop.png): endpoints por ID, distância e aviso discreto.

As capturas antigas regeneradas incidentalmente pela suíte foram retiradas do
diff. As três capturas desta fase permanecem como evidência, sem dados reais,
credenciais, tokens, traces ou HAR no repositório.

## Limites deliberados

- NCM opcional e código IBGE persistente foram avaliados e adiados, sem migration.
- A consulta CNPJ retorna legal_name/trade_name, mas o formulário atual de Locais
  aplica nome fantasia/razão social como sugestão de `name`. CRUD empresarial de
  Company/Branch ainda não existe; sua implementação não foi ampliada nesta fase.
- ANTT/eixos/capacidade futuros terão associação por vehicle_type_id, sem valores
  ou regras regulatórias presumidos. Catálogo inicial validado é Carreta/Truck.
- Cache e limites por processo: infraestrutura compartilhada será necessária
  antes de escalar workers/instâncias. CNPJ tem um provider e fallback manual.

## Reprodução

```sh
# backend/
.venv/bin/pytest -q
.venv/bin/ruff check .
.venv/bin/ruff format --check .

# frontend/
npm run build
npm run lint
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --workers=1 \
  --global-timeout=240000 --output=/tmp/proa-phase2c1-regression
```
