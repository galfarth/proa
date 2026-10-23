# Auditoria e carga inicial dos cadastros Eleva Química

Data: 23/10/2026. Banco consultado: PostgreSQL configurado no backend. A cópia
de trabalho não contém `.git`; por isso o commit `122ab7c` não pôde ser
verificado. A limpeza autorizada foi executada somente por inativação; não
houve exclusão física nem alteração de referências históricas.

## Inventário anterior à carga

| Grupo | Quantidade | Dependências e risco |
| --- | ---: | --- |
| Empresas / filiais | 43 / 4 | Autenticação, memberships e todos os módulos operacionais. |
| Unidades | 3 | Produtos, demandas e contratos. |
| Produtos / embalagens | 4 / 7 | Demandas e contratos; havia dois produtos `CLORETO`. |
| Locais / rotas | 9 / 1 | Demandas, contratos e CT-es. |
| Demandas / Bids / propostas | 17 / 14 / 12 | Histórico operacional preservado. |
| Contratos / CT-es / faturas | 7 / 12 / 7 | Histórico financeiro preservado. |
| Auditorias / pendências | 15 / 4 | Logs e evidências preservados. |
| Transportadoras | 42 | CNPJs e filiais não foram unificados por semelhança de nome. |
| Tipos / implementos de veículo | 13 / 13 | Catálogos globais. |

## Backup e migrations

- Backup lógico pré-migração em `backups/pre-eleva-rebuild-20261023`.
- Manifesto validado: 39 tabelas, 1.024 linhas, revisão Alembic
  `20261023_0022`, hash SHA-256 por arquivo CSV.
- Migrations aditivas aplicadas até `20261023_0027`.
- `alembic check`: sem operações novas detectadas.

## Estrutura implementada

- Relação muitos-para-muitos configurável entre produtos e embalagens.
- Tipo de embalagem, peso nominal e unidade de contagem.
- Quantidade de embalagens calculada e persistida na demanda.
- Conversão exata de TON/KG para unidades e sacos, sem arredondamento
  silencioso; granel não possui contagem e IBC permanece bloqueado.
- Parceiros comerciais com papéis de cliente, fornecedor e faturado.
- Destinatários, endereços de entrega incompletos identificados e código IBGE.
- Armazéns, identificadores operacionais e vínculo com fornecedores.
- Códigos automáticos alocados no backend e protegidos por unicidade no banco.
- Escopo por empresa aplicado no backend.
- Operador do armazém protegido também no banco por chave estrangeira composta
  com a empresa.
- Criação, edição, ativação/inativação, pesquisa e paginação disponíveis nas
  telas de parceiros, destinatários, endereços e armazéns.

## Carga aplicada

- Unidades canônicas: `TON`, `KG`, `UN`, `SC`.
- Embalagens: `BIG BAG 1000KG`, `GRANEL`, `IBC`, `SACARIA 50KG`.
- Oito produtos inequívocos adicionados. `CLORETO` não foi criado novamente
  porque existem dois registros anteriores com esse nome.
- 26 parceiros, 4 destinatários, 26 endereços e os armazéns COPAS/ROO e
  ANDALI/RVD foram gravados.
- O catálogo IBGE oficial local foi validado com 5.571 municípios. O endereço
  `COAGRIL - BONFINÓPOLIS/MG` não foi criado, pois esse nome não corresponde a
  um município oficial de Minas Gerais na fonte disponível.
- A segunda execução do importador criou zero registros e fez zero alterações.

## Pendências de dados

- Escolher qual dos dois IDs de `CLORETO` será canônico e como migrar suas
  referências.
- Informar as compatibilidades produto–embalagem. Nenhuma combinação foi
  presumida; enquanto não houver vínculo, a demanda bloqueia a embalagem.
- Confirmar se o destino COAGRIL pretendido é `Bonfinópolis de Minas/MG` ou
  outro município.
- Confirmar peso nominal do IBC.
- Confirmar CNPJs, endereços completos e classificação fiscal dos
  destinatários antes de marcar identidades como confirmadas.

## Limpeza controlada executada após autorização

- O plano revisado está em `cleanup-dry-run.json` e a evidência aplicada em
  `cleanup-applied.json`: 27 inativações, sendo
  20 transportadoras `DEMO-PROSPECT-*`, 3 locais de demonstração/teste, 3
  embalagens legadas/teste e o produto genérico `SULFATO`.
- `SULFATO` possui uma demanda histórica; `BIG BAG 1.000KG` possui 15 demandas
  e 7 contratos. A proposta apenas os inativa para novas operações e preserva
  todas as referências históricas.
- O `CLORETO` ativo e referenciado foi preservado como registro operacional;
  o registro antigo já estava inativo e não recebeu novas referências.
- Avaliar a equivalência entre `BIG BAG 1.000KG` e `BIG BAG 1000KG`.
- Manter `SULFATO` genérico separado até existir decisão entre compactado e
  cristal.

O dry-run posterior (`cleanup-post-apply.json`) retornou lista vazia. Nenhum
registro foi apagado e as referências históricas permaneceram nos IDs originais.
Uma auditoria posterior localizou ainda `BIG BAG 500KG`, fora da lista oficial e
sem vínculos. A evidência complementar (`cleanup-supplemental-dry-run.json` e
`cleanup-supplemental-applied.json`) registra sua inativação, totalizando 28.

## Validação executada

- Backend completo: 226 testes aprovados, 1 ignorado.
- Casos direcionados: 23 aprovados.
- Frontend: build TypeScript/Vite e ESLint aprovados.
- E2E real sem interceptações: 2 aprovados, cobrindo proteção de rota, login
  responsivo e autenticação exigida pela nova API.
- Navegador conectado não estava disponível; o Playwright Chromium local foi
  usado. O E2E autenticado permanece bloqueado pela ausência das variáveis
  públicas Supabase no frontend e de uma credencial de teste autorizada.
