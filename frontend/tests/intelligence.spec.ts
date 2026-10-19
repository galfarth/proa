import coefficients from '../../backend/app/domain/antt/coefficients/2026-09-30.json' with { type: 'json' }
import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData, selectCatalog } from './master-data-fixtures'
test('Inteligência: navegação e indisponibilidade explícita sem resultados fictícios', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true)
  const catalogs = await mockMasterData(page)
  catalogs.routes.push({ company_id: catalogs.locations[0].company_id, id: 'route-antt', code: 'ROTA-ANTT', name: 'Rota conferida', is_active: true, origin_location_id: catalogs.locations[0].id, destination_location_id: catalogs.locations[1].id, distance_km: '840.000' })
  await page.route('**/api/v1/intelligence/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/history')) return route.fulfill({ json: [] })
    if (path.endsWith('/coefficients')) return route.fulfill({ json: coefficients })
    if (path.endsWith('/calculate')) {
      const parameters = route.request().postDataJSON()
      expect(parameters.classification_confirmed).toBe(true)
      expect(parameters.table).toBe('A')
      expect(parameters.origin).toBeTruthy(); expect(parameters.destination).toBeTruthy(); expect(parameters.branch_id).toBeTruthy(); expect(parameters.applicability_confirmed).toBe(true); expect(parameters.distance_reference).toBe('Roteiro rodoviário conferido')
      const coefficient = coefficients.tables.A.find((r: { cargo_type: string; axle_count: number }) => r.cargo_type === parameters.cargo_type && r.axle_count === parameters.axle_count)
      return route.fulfill({ json: { parameters, ...coefficient, floor_total: '7734.88', total_with_additions: '7734.88', empty_return_cost: '0.00', return_CCD: null, version: coefficients.version, coefficients_sha256: 'verified-test', calculation_id: 'test-calculation', effective_axle_count: parameters.axle_count, confirmed_through: coefficients.confirmed_through, regulation: coefficients.regulation, effective_from: coefficients.effective_from, source: coefficients.source, exclusions: 'Referência regulatória.' } })
    }
    return route.fulfill({ json: { status: 'MODEL_NOT_TRAINED', message: 'Previsão para esta operação indisponível: o experimento histórico é exploratório e não foi promovido para uso operacional.', experimental_evaluation: { status: 'EXPLORATORY_RETROSPECTIVE', model_version: 'conab-exploratory-20261019-reviewed', source: 'CONAB', unit: 'BRL_PER_TON', records: { input: 868, used: 846, rejected: 22 }, period: ['2023-11', '2026-08'], partitions: { train: { rows: 454, periods: ['2023-11', '2025-10'] }, validation: { rows: 171, periods: ['2025-11', '2025-12'] }, test: { rows: 221, periods: ['2026-01', '2026-08'] } }, selection: 'Seleção pela validação.', models: { BASELINE: { validation: { MAE: 71.86, RMSE: 93.86, MAPE: 36.86, R2: -0.0216 }, test: { MAE: 80.11, RMSE: 110.15, MAPE: 32.38, R2: -0.1403 } }, RLM: { validation: { MAE: 15.58, RMSE: 19.73, MAPE: 7.75, R2: 0.9549 }, test: { MAE: 26.82, RMSE: 33.38, MAPE: 10.88, R2: 0.8953 } }, SVR: { validation: { MAE: 19.93, RMSE: 25, MAPE: 9.92, R2: 0.9275 }, test: { MAE: 28.74, RMSE: 34.82, MAPE: 14.69, R2: 0.8861 } }, MLP: { validation: { MAE: 17.85, RMSE: 23.5, MAPE: 8.36, R2: 0.936 }, test: { MAE: 58.16, RMSE: 64.76, MAPE: 28.37, R2: 0.6059 } } }, unseen_route_diagnostic: { RLM_MAE_min: 38.63, RLM_MAE_max: 42.37 }, limitations: ['Pesquisa mensal, não frete contratado.'], antt_comparison: { status: 'NOT_COMPARABLE_FOR_THIS_EXPERIMENT', reason: 'Período e variáveis não permitem comparação correspondente.' }, evidence: 'docs/validation/final-acceptance-2026-10-19/REPORT.md' } } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  for (const mode of ['predictions', 'antt']) {
    await page.goto(`/app/intelligence/${mode}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(mode === 'antt' ? 'Simulador de Piso Mínimo ANTT' : 'Análise preditiva de fretes')
    if (mode === 'predictions') {
    await expect(page.getByText(/experimento histórico é exploratório/)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Experimento histórico CONAB' })).toBeVisible()
    await expect(page.getByRole('row', { name: /RLM \(candidata\).*26,82.*33,38/ })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Origem', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Calcular', exact: true })).toBeEnabled()
    await selectCatalog(page, 'Origem', 'PORTO', 'PORTO')
    await selectCatalog(page, 'Destino', 'DESTINO', 'DESTINO')
    await selectCatalog(page, 'Produto', 'KCL', 'KCL')
    await selectCatalog(page, 'Embalagem', 'BAG', 'BAG')
    await selectCatalog(page, 'Tipo de veículo', 'Carreta', 'CARRETA')
    await page.getByLabel('Volume (t)', { exact: true }).fill('40')
    } else {
      await selectCatalog(page, 'Rota cadastrada (opcional)', 'ROTA-ANTT', 'ROTA-ANTT')
      await page.getByRole('heading', { name: 'Informações da carga e da rota' }).click()
      await expect(page.getByRole('combobox', { name: 'Origem', exact: true })).toHaveValue(/PORTO/)
      await expect(page.getByRole('combobox', { name: 'Destino', exact: true })).toHaveValue(/DESTINO/)
      await expect(page.getByLabel('Volume (t)', { exact: true })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Previsão PROA' })).toHaveCount(0)
    }
    await page.getByLabel('Data prevista', { exact: true }).fill('2026-10-09')
    {
      await page.getByLabel('Distância (km)', { exact: true }).fill('840')
      await page.getByLabel('Número de eixos', { exact: true }).fill('7')
    }
    await page.getByLabel('Tabela ANTT', { exact: true }).selectOption('A')
    await page.getByLabel('Tipo de carga ANTT', { exact: true }).selectOption('Granel sólido')
    await page.getByLabel('Fonte da distância rodoviária', { exact: true }).fill('Roteiro rodoviário conferido')
    await page.getByRole('checkbox', { name: /Confirmo a distância/ }).check()
    await page.getByRole('checkbox', { name: /Operação remunerada/ }).check()
    await page.getByRole('button', { name: 'Calcular', exact: true }).click()
    await expect(page.getByRole('link', { name: 'Consultar fonte oficial ANTT' })).toBeVisible()
    await page.getByText('Memória de cálculo e parâmetros', { exact: true }).click()
    await expect(page.locator('.intelligence-result')).toContainText('840 km')
    for (const width of [1600, 1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      await page.screenshot({ path: `../docs/validation/antt-official/intelligence-${mode}-${width}.png`, fullPage: true })
    }
  }
  expect(errors).toEqual([])
})
