import coefficients from '../../backend/app/domain/antt/coefficients/2026-09-30.json' with { type: 'json' }
import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData, selectCatalog } from './master-data-fixtures'
test('Inteligência: navegação e indisponibilidade explícita sem resultados fictícios', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true)
  const catalogs = await mockMasterData(page)
  catalogs.routes.push({ company_id: catalogs.locations[0].company_id, id: 'route-antt', code: 'ROTA-ANTT', name: 'Rota conferida', is_active: true, origin_location_id: catalogs.locations[0].id, destination_location_id: catalogs.locations[1].id, distance_km: '840.000' })
  await page.route('**/api/v1/integrations/municipalities**', async route => {
    const url = new URL(route.request().url())
    const state = url.searchParams.get('state')
    const query = url.searchParams.get('query')?.toLocaleLowerCase('pt-BR') ?? ''
    const items = state === 'SC' || query.includes('sao') || query.includes('francisco') ? [{ ibge_code: '4218302', name: 'São Francisco do Sul', state: 'SC' }] : [{ ibge_code: '5102678', name: 'Campo Verde', state: 'MT' }]
    return route.fulfill({ json: { source: 'IBGE — API de Localidades', items } })
  })
  await page.route('**/api/v1/intelligence/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/calculate')) {
      const body = route.request().postDataJSON()
      expect(body.contracted_vehicle_unit).toBe('COMPOSITION')
      expect(body.operation_mode).toBe('CONVENTIONAL')
      expect(body.table).toBe('A')
      return route.fulfill({ json: { parameters: { origin: 'São Francisco do Sul/SC', destination: 'Campo Verde/MT', operation_date: '2026-10-09', distance_reference: 'Rota cadastrada: ROTA-ANTT', toll_value: '0.00', return_distance_km: null, distance_km: '840.000', distance_source: 'CONFIRMED_ROUTE', cargo_type: 'Granel sólido', axle_count: 7, table: 'A', vehicle_type: '' }, version: coefficients.version, coefficients_sha256: 'integrity-hash', calculation_id: 'calculation-demo', confirmed_through: '2026-10-19', effective_until: null, effective_axle_count: 7, displacement_cost: '6349.844', floor_total: '7029.85', minimum_freight: '7029.85', empty_return_cost: '0.00', total_with_additions: '7029.85', return_CCD: null, CCD: '7.5641', CC: '680.01', regulation: coefficients.regulation, effective_from: '2026-09-30', source: coefficients.source, exclusions: 'Piso regulatório, sem pedágio.' } })
    }
    if (path.endsWith('/history')) return route.fulfill({ json: [] })
    if (path.endsWith('/versions')) return route.fulfill({ json: [{ id: 'version-22', code: 'portaria-suroc-22-2026', regulation: coefficients.regulation, act_type: 'Portaria SUROC', act_number: '22/2026', publication_date: '2026-09-29', effective_from: '2026-09-30', effective_until: null, confirmed_through: coefficients.confirmed_through, source: coefficients.source, source_sha256: 'source-hash', coefficients_sha256: 'coefficient-hash', diesel_reference_price: '7.33', coefficient_count: 272 }] })
    if (path.endsWith('/coefficients')) {
      const operationDate = new URL(route.request().url()).searchParams.get('operation_date')
      if (operationDate && operationDate > coefficients.confirmed_through) return route.fulfill({ status: 422, json: { detail: 'Nenhuma tabela oficial validada para esta data.' } })
      return route.fulfill({ json: coefficients })
    }
    if (path.endsWith('/distance-curve')) return route.fulfill({ json: { status: 'OFFICIAL_BASE_FORMULA_SCENARIO', version: 'portaria-suroc-22-2026', regulation: coefficients.regulation, effective_from: coefficients.effective_from, confirmed_through: coefficients.confirmed_through, source: coefficients.source, table: 'A', cargo_type: 'Granel sólido', axle_count: 7, CCD: '7.5641', CC: '680.01', formula: 'distance_km × CCD + CC', exclusions: 'Base da fórmula apenas; não inclui retorno ou pedágio.', points: [{ distance_km: '420', base_floor: '3853.73' }, { distance_km: '840', base_floor: '7027.85' }] } })
    if (path.endsWith('/category-curve')) return route.fulfill({ json: { status: 'OFFICIAL_CATEGORY_SCENARIO', version: 'portaria-suroc-22-2026', source: coefficients.source, cargo_type: 'Granel sólido', axle_count: 7, excluded_categories: ['C', 'D'], exclusion_reasons: { C: 'exige confirmação de enquadramento de alto desempenho', D: 'exige confirmação de enquadramento de alto desempenho' }, methodology_note: 'Enquadramentos veiculares distintos.', series: { A: [{ distance_km: '420', base_floor: '3853.73' }, { distance_km: '840', base_floor: '7027.85' }], B: [{ distance_km: '420', base_floor: '3459.23' }, { distance_km: '840', base_floor: '6294.88' }] } } })
    if (path.endsWith('/experiments/catalog')) return route.fulfill({ json: { status: 'EXPLORATORY_RETROSPECTIVE', source: 'CONAB — pesquisa mensal de preços de frete', unit: 'R$/t', records: 846, rejected_records: 22, dataset_hash: 'reviewed-dataset-hash', period: ['2023-11', '2026-08'], observed_months: ['2023-11', '2024-10', '2024-11', '2025-01', '2025-08', '2025-10', '2025-11', '2025-12', '2026-01', '2026-07', '2026-08'], missing_months: ['2023-12'], distance_range_km: [120, 3000], routes: [{ origin_city: 'Baixa Grande do Ribeiro', origin_state: 'PI', destination_city: 'São Luís', destination_state: 'MA', route_key: 'Baixa Grande do Ribeiro/PI->São Luís/MA' }], available_attributes: ['origin_city', 'origin_state', 'destination_city', 'destination_state', 'distance_km', 'date', 'freight_per_ton'], unavailable_attributes: ['product', 'packaging', 'vehicle_type', 'axle_count', 'volume_t', 'publication_timestamp'], forecast_horizons: { status: 'UNSUPPORTED', reason: 'A série mensal observada é esparsa e não registra data de publicação.' } } })
    if (path.endsWith('/experiments/backtest')) {
      const query = new URL(route.request().url()).searchParams
      expect(query.get('origin_city')).toBe('Baixa Grande do Ribeiro')
      expect(query.get('destination_city')).toBe('São Luís')
      const rows = ['RLM', 'SVR', 'MLP', 'BASELINE'].flatMap(model => [{ date: '2025-08', route_key: 'Baixa Grande do Ribeiro/PI->São Luís/MA', origin_city: 'Baixa Grande do Ribeiro', origin_state: 'PI', destination_city: 'São Luís', destination_state: 'MA', distance_km: 810, actual: 240, model, predicted: model === 'RLM' ? 250 : 260, error: model === 'RLM' ? 10 : 20, absolute_error: model === 'RLM' ? 10 : 20, route_seen_in_training: true, source_url: 'https://www.gov.br/conab/test.pdf' }, { date: '2025-10', route_key: 'Baixa Grande do Ribeiro/PI->São Luís/MA', origin_city: 'Baixa Grande do Ribeiro', origin_state: 'PI', destination_city: 'São Luís', destination_state: 'MA', distance_km: 810, actual: 260, model, predicted: model === 'RLM' ? 254 : 250, error: model === 'RLM' ? -6 : -10, absolute_error: model === 'RLM' ? 6 : 10, route_seen_in_training: true, source_url: 'https://www.gov.br/conab/test.pdf' }])
      return route.fulfill({ json: { status: 'EXPLORATORY_BACKTEST', source: 'CONAB — pesquisa mensal de preços de frete', unit: 'R$/t', dataset_hash: 'reviewed-dataset-hash', date_resolution: 'MONTH', publication_time_available: false, training_rule: 'Expanding window, com treino em competências anteriores.', model_selection: 'Sem seleção pelo conjunto de teste.', limitations: ['Pesquisa mensal; não equivale a fretes contratados.'], filters: {}, data_summary: { rows: 2, mean: 250, median: 250, minimum: 240, maximum: 260, period: ['2025-08', '2025-10'], observed_months: ['2025-08', '2025-10'], routes: 1, histogram: [{ from: 240, to: 250, count: 1 }, { from: 250, to: 260, count: 1 }] }, folds: [{ target_month: '2025-08', train_rows: 300, test_rows: 1, train_months: ['2023-11', '2024-10', '2024-11', '2025-01', '2025-07'], gap_months_since_last_observation: 6, routes_in_train: 80, routes_in_test: 1, unseen_routes_in_test: 0 }, { target_month: '2025-10', train_rows: 301, test_rows: 1, train_months: ['2023-11', '2024-10', '2024-11', '2025-01', '2025-08'], gap_months_since_last_observation: 1, routes_in_train: 81, routes_in_test: 1, unseen_routes_in_test: 0 }], metrics: { RLM: { MAE: 8, RMSE: 8.25, MAPE: 3.2, R2: 0.8, rows: 2 }, SVR: { MAE: 15, RMSE: 16, MAPE: 6, R2: 0.6, rows: 2 }, MLP: { MAE: 20, RMSE: 22, MAPE: 8, R2: 0.4, rows: 2 }, BASELINE: { MAE: 30, RMSE: 32, MAPE: 12, R2: 0.1, rows: 2 } }, predictions: rows } })
    }
    if (path.endsWith('/calculate')) {
      const parameters = route.request().postDataJSON()
      expect(parameters.classification_confirmed).toBe(true)
      expect(parameters.table).toBe('A')
      expect(parameters.origin).toBeTruthy(); expect(parameters.destination).toBeTruthy(); expect(parameters.branch_id).toBeTruthy(); expect(parameters.applicability_confirmed).toBe(true); expect(parameters.distance_reference).toBe('Roteiro rodoviário conferido')
      const coefficient = coefficients.tables.A.find((r: { cargo_type: string; axle_count: number }) => r.cargo_type === parameters.cargo_type && r.axle_count === parameters.axle_count)
      return route.fulfill({ json: { parameters, ...coefficient, displacement_cost: '6914.54', floor_total: '7734.88', total_with_additions: '7734.88', empty_return_cost: '0.00', return_CCD: null, version: coefficients.version, coefficients_sha256: 'verified-test', calculation_id: 'test-calculation', effective_axle_count: parameters.axle_count, confirmed_through: coefficients.confirmed_through, regulation: coefficients.regulation, effective_from: coefficients.effective_from, source: coefficients.source, exclusions: 'Referência regulatória.' } })
    }
    return route.fulfill({ json: { status: 'MODEL_NOT_TRAINED', message: 'Previsão para esta operação indisponível: o experimento histórico é exploratório e não foi promovido para uso operacional.', experimental_evaluation: { status: 'EXPLORATORY_RETROSPECTIVE', model_version: 'conab-exploratory-20261019-reviewed', source: 'CONAB', unit: 'BRL_PER_TON', records: { input: 868, used: 846, rejected: 22 }, period: ['2023-11', '2026-08'], partitions: { train: { rows: 454, periods: ['2023-11', '2025-10'] }, validation: { rows: 171, periods: ['2025-11', '2025-12'] }, test: { rows: 221, periods: ['2026-01', '2026-08'] } }, selection: 'Seleção pela validação.', models: { BASELINE: { validation: { MAE: 71.86, RMSE: 93.86, MAPE: 36.86, R2: -0.0216 }, test: { MAE: 80.11, RMSE: 110.15, MAPE: 32.38, R2: -0.1403 } }, RLM: { validation: { MAE: 15.58, RMSE: 19.73, MAPE: 7.75, R2: 0.9549 }, test: { MAE: 26.82, RMSE: 33.38, MAPE: 10.88, R2: 0.8953 } }, SVR: { validation: { MAE: 19.93, RMSE: 25, MAPE: 9.92, R2: 0.9275 }, test: { MAE: 28.74, RMSE: 34.82, MAPE: 14.69, R2: 0.8861 } }, MLP: { validation: { MAE: 17.85, RMSE: 23.5, MAPE: 8.36, R2: 0.936 }, test: { MAE: 58.16, RMSE: 64.76, MAPE: 28.37, R2: 0.6059 } } }, unseen_route_diagnostic: { RLM_MAE_min: 38.63, RLM_MAE_max: 42.37 }, limitations: ['Pesquisa mensal, não frete contratado.'], antt_comparison: { status: 'NOT_COMPARABLE_FOR_THIS_EXPERIMENT', reason: 'Período e variáveis não permitem comparação correspondente.' }, evidence: 'docs/validation/final-acceptance-2026-10-19/REPORT.md' } } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  for (const mode of ['predictions', 'antt']) {
    await page.goto(`/app/intelligence/${mode}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(mode === 'antt' ? 'Simulador de Piso Mínimo ANTT' : 'Análise preditiva de fretes')
    if (mode === 'predictions') {
    await expect(page.getByRole('heading', { name: 'Análise histórica e backtesting' })).toBeVisible()
    await page.getByLabel('Local de embarque (histórico)').selectOption('Baixa Grande do Ribeiro|PI')
    await page.getByLabel('Local de entrega (histórico)').selectOption('São Luís|MA')
    await page.getByRole('button', { name: 'Executar análise histórica' }).click()
    await expect(page.getByRole('heading', { name: 'Valor observado e estimado (R$/t)' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Erro médio em cada competência (R$/t)' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Comparação entre métodos' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Distribuição dos preços históricos' })).toBeVisible()
    await expect(page.getByText('R$ 8,00', { exact: true })).toBeVisible()
    const exportPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar CSV' }).click()
    expect((await exportPromise).suggestedFilename()).toBe('proa-backtest-rlm.csv')
    await expect(page.getByRole('heading', { name: 'Estimativa para uma nova operação indisponível' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Consultar estimativa', exact: true })).toHaveCount(0)
    await expect(page.getByLabel('Volume (t)', { exact: true })).toHaveCount(0)
    for (const width of [1600, 1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      await page.screenshot({ path: `../docs/validation/intelligence-central/intelligence-${mode}-${width}.png`, fullPage: true })
    }
    continue
    } else {
      await selectCatalog(page, 'Rota cadastrada (opcional)', 'ROTA-ANTT', 'ROTA-ANTT')
      await expect(page.getByRole('heading', { name: 'Etapa 1 — Rota e carga' })).toBeVisible()
      await expect(page.getByRole('combobox', { name: 'Origem (município/UF)' })).toHaveValue('São Francisco do Sul/SC')
      await expect(page.getByRole('combobox', { name: 'Destino (município/UF)' })).toHaveValue('Campo Verde/MT')
      const origin = page.getByRole('combobox', { name: 'Origem (município/UF)' })
      await origin.click()
      await origin.fill('São Francisco do Sul')
      await expect(page.getByRole('option', { name: /São Francisco do Sul\/SC/ })).toBeVisible()
      await origin.press('ArrowDown')
      await origin.press('Enter')
      await expect(origin).toHaveValue('São Francisco do Sul/SC')
      await selectCatalog(page, 'Rota cadastrada (opcional)', 'ROTA-ANTT', 'ROTA-ANTT')
      const distanceInput = page.getByLabel('Distância rodoviária (km)', { exact: true })
      await distanceInput.fill('841')
      await expect(page.getByRole('combobox', { name: 'Rota cadastrada (opcional)' })).toHaveValue('')
      await expect(page.getByLabel('Fonte da distância rodoviária')).toHaveValue('')
      await selectCatalog(page, 'Rota cadastrada (opcional)', 'ROTA-ANTT', 'ROTA-ANTT')
      await expect(distanceInput).toHaveValue('840.000')
      await expect(page.getByLabel('Volume (t)', { exact: true })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Previsão PROA' })).toHaveCount(0)
      await expect(page.getByText('Versões normativas persistidas')).toBeVisible()
    }
    await page.getByLabel('Data da operação', { exact: true }).fill('2026-10-22')
    if (mode === 'antt') {
      await expect(page.getByRole('alert')).toContainText('O PROA não possui coeficientes oficiais confirmados para 22/10/2026')
      await expect(page.getByRole('alert')).toContainText('Portaria SUROC 22/2026 foi confirmada somente até 19/10/2026')
      await expect(page.getByRole('button', { name: 'Continuar para os parâmetros' })).toBeDisabled()
    }
    await page.getByLabel('Data da operação', { exact: true }).fill('2026-10-09')
    if (mode === 'antt') {
      await expect(page.getByRole('alert')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Continuar para os parâmetros' })).toBeEnabled()
    }
    await page.getByLabel('Distância rodoviária (km)', { exact: true }).fill('840')
    await page.getByRole('button', { name: 'Continuar' }).click()
    if (mode === 'antt') {
      await expect(page.getByRole('group', { name: /É composição veicular/ })).toBeVisible()
      await expect(page.getByRole('group', { name: 'É operação de alto desempenho?' })).toBeVisible()
      await expect(page.getByRole('group', { name: 'Retorno vazio obrigatório?' })).toBeVisible()
      await page.setViewportSize({ width: 1600, height: 1000 })
      await page.screenshot({ path: '../docs/validation/intelligence-central/intelligence-antt-parameters-1600.png', fullPage: true })
    }
    await page.getByLabel('Tipo de carga ANTT').selectOption('Granel sólido')
    await page.getByRole('group', { name: /É composição veicular/ }).getByRole('radio', { name: 'Sim' }).check()
    await page.getByRole('group', { name: 'É operação de alto desempenho?' }).getByRole('radio', { name: 'Não' }).check()
    await page.getByLabel('Número de eixos').selectOption('7')
    await page.getByRole('group', { name: 'Retorno vazio obrigatório?' }).getByRole('radio', { name: 'Sim' }).check()
    await expect(page.getByLabel('Hipótese normativa do retorno vazio')).toBeVisible()
    await page.getByRole('group', { name: 'Retorno vazio obrigatório?' }).getByRole('radio', { name: 'Não' }).check()
    await page.getByLabel('Pedágio da operação (R$)').fill('0')
    await page.getByRole('checkbox', { name: /Confirmo a distância rodoviária/ }).check()
    await page.getByRole('checkbox', { name: /Confirmo que é transporte remunerado/ }).check()
    await page.getByRole('button', { name: 'Calcular piso mínimo' }).click()
    await expect(page.getByRole('link', { name: 'Consultar fonte oficial ANTT' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Variação da distância' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Enquadramentos disponíveis' })).toBeVisible()
    await page.getByText('Ver memória de cálculo', { exact: true }).click()
    await expect(page.locator('.intelligence-result')).toContainText('840 km')
    for (const width of [1600, 1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      await page.screenshot({ path: `../docs/validation/intelligence-central/intelligence-${mode}-${width}.png`, fullPage: true })
    }
  }
  expect(errors).toEqual([])
})
