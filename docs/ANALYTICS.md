# Indicadores por período

Os endpoints `GET /api/v1/dashboard/analytics` e
`GET /api/v1/dashboard/analytics/export/{csv|xlsx}` usam a mesma consulta
com autorização de empresa, filial e perfil. CARRIER acessa somente seus
próprios registros. Exportações neutralizam fórmulas em células textuais.

O período inclui datas de criação UTC, com limite de 366 dias; o comparativo
usa o intervalo imediatamente anterior de mesma duração. São considerados
os estados atuais dos registros, não snapshots históricos de fechamento.

- Frete contratado: soma do valor dos contratos, excluindo rascunhos e cancelados.
- Volume contratado: soma dos volumes nos contratos com preço por tonelada registrado.
- Custo/t: soma dos fretes dessa mesma coorte dividida pelo volume, sem média de médias.
- Faturado: soma das faturas enviadas e não canceladas, por criação.
- Diferença auditada: soma absoluta da diferença da última auditoria de cada fatura.
  Ausência de auditoria é indicada no detalhamento, não comprova regularidade.
- Resolução: média de horas entre abertura e resolução das pendências relacionadas
  às faturas da coorte, somente quando resolvidas.
- Conversão: propostas atualmente selecionadas / propostas criadas no período.
- Frota: veículos individuais ativos e disponíveis da empresa, posição atual.

Filtros de rota, tipo de veículo e base de preço afetam os contratos; faturas
mantêm composição integral. Demandas, Bids e propostas têm coorte própria por
criação. Valores mensais contratado/faturado não representam conciliação
entre os mesmos documentos. O limite de 20 mil registros exige refinar filtros,
sem truncamento silencioso. Economia, viagens, atrasos e custo/km permanecem
indisponíveis sem base comparável confiável.

O painel é carregado sob demanda e usa SVG nativo. Não adiciona biblioteca
pesada de gráficos às páginas operacionais. CSV/Excel são gerados no backend.

## Administração

`GET /admin/analytics` é restrito a ADMIN: total atual de empresas e usuários
ativos/inativos, distribuição dos usuários por perfil e eventos persistidos
por tipo de recurso nos últimos 30 dias. Não agrega valores financeiros
privados das operações. Aparece na tela de Usuários, com atualização explícita.
Logs não equivalem a telemetria de uso ou erros; convites e último acesso
continuam indisponíveis para indicadores.

Filtros adicionais: `contract_status` usa a expiração efetiva do contrato;
`invoice_status` restringe faturas e suas auditorias/pendências relacionadas.
A interface oferece seleção de veículo por ID (incluindo inativos históricos),
situação dos contratos e das faturas. Limpar filtros preserva o período escolhido.

O seletor de Transportadora usa IDs derivados exclusivamente dos contratos e
faturas autorizados no contexto ativo. Não consulta um catálogo global de
concorrentes. As opções permanecem estáveis ao aplicar filtros de período ou
situação; CARRIER não recebe o seletor de outras transportadoras.
