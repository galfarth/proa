import { expect, test, type Page } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData, selectCatalog } from './master-data-fixtures'

const RANGE_ERROR = 'Capacidade por veículo fora do esperado para Rodotrem 9 eixos (entre 12 e 58 t).'

/** The catalog vehicle becomes a 9-axle rodotrem with the range the API derives. */
async function rodotremCatalog(page: Page) {
  const catalogs = await mockMasterData(page)
  Object.assign(catalogs['vehicle-types'][0], { name: 'Rodotrem 9 eixos', category: 'COMBINATION', axle_count: 9, typical_payload_t: '48', payload_min_t: '12', payload_max_t: '58' })
}

test('Demanda: capacidade implausível bloqueada no campo e aviso de carga típica no piso ANTT', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER'); await rodotremCatalog(page)
  await page.route('**/api/v1/intelligence/antt/coefficients', route => route.fulfill({ json: { tables: { A: [{ cargo_type: 'Carga Geral', axle_count: 9 }] } } }))
  await page.route('**/api/v1/intelligence/antt/demand-reference', route => route.fulfill({ json: {
    cargo_type: 'Carga Geral', vehicle_type: 'Rodotrem 9 eixos', axle_count: 9, distance_km: '1000', CCD: '9.4114', CC: '903.32',
    per_vehicle: '10314.72', payload_t: '48', payload_source: 'TYPICAL_FALLBACK', vehicles: 2, total: '20629.44', per_ton: '214.89', warning: '',
    version: '2026-09-30', regulation: 'Portaria SUROC', requires_revalidation: false, validity_note: '', exclusions: 'Não inclui pedágio.',
  } }))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/demands/new')
  for (const [label, term, option] of [['Produto', 'KCL', 'KCL'], ['Origem', 'PORTO', 'São Francisco'], ['Destino', 'DESTINO', 'Campo Verde'], ['Embalagem compatível', 'BAG', 'Big Bag'], ['Unidade', 'TON', 'Toneladas']]) await selectCatalog(page, label, term, option)
  for (const [label, value] of [['Distância (km)', '1000'], ['Volume total', '96'], ['Carregamento — início', '2026-12-20'], ['Carregamento — fim', '2026-12-21']]) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('radio', { name: 'Rodotrem 9 eixos' }).check()
  await page.getByText('Mais requisitos do veículo e da entrega').click()
  const capacity = page.getByLabel('Capacidade mínima por veículo (t)', { exact: true })
  await expect(page.getByText('Típico para este veículo: 48 t')).toBeVisible()
  await expect(capacity).toHaveAttribute('min', '12')
  await expect(capacity).toHaveAttribute('max', '58')
  await capacity.fill('0.001')
  await page.getByRole('button', { name: 'Continuar para condições' }).click()
  await expect(capacity).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText(RANGE_ERROR).first()).toBeVisible()
  await capacity.fill('50')
  await page.getByRole('button', { name: 'Continuar para condições' }).click()
  const floor = page.getByRole('complementary', { name: 'Piso mínimo ANTT de referência' })
  await floor.getByLabel('Tipo de carga ANTT').selectOption('Carga Geral')
  await expect(floor.getByText('CCD 9,4114 + CC 903,32', { exact: false })).toBeVisible()
  await expect(floor.getByText('A capacidade informada na demanda estava fora do esperado; usamos a carga típica do veículo (48 t).')).toBeVisible()
  await expect(floor.getByText('R$ 20.629,44')).toBeVisible()
})

test('Frota: capacidade implausível no campo, antes e depois de enviar à API', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER'); await rodotremCatalog(page)
  await page.route('**/api/v1/companies/*', route => route.fulfill({ json: { id: 'company', legal_name: 'Transportadora teste', trade_name: 'Transportadora teste', tax_id: null, company_type: 'CARRIER', is_active: true, details: {}, branches: [], vehicle_types: [] } }))
  await page.route('**/api/v1/companies/*/fleet/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/implements') || route.request().method() === 'GET') return route.fulfill({ json: { items: [] } })
    return route.fulfill({ status: 422, json: { detail: [{ loc: ['body', 'capacity_t'], msg: `Value error, ${RANGE_ERROR}`, type: 'value_error' }] } })
  })
  await login(page, 'CARRIER', true); await expect(page).toHaveURL('/carrier'); await page.goto('/carrier/company')
  await page.getByRole('button', { name: 'Nova capacidade' }).click()
  await selectCatalog(page, 'Tipo de veículo', 'CARRETA', 'Rodotrem')
  const capacity = page.getByLabel('Capacidade declarada (t)', { exact: true })
  await expect(page.getByText('Típico para este veículo: 48 t')).toBeVisible()
  await expect(capacity).toHaveAttribute('min', '12')
  await expect(capacity).toHaveAttribute('max', '58')
  // Caught in the form (the browser's own range check), before any request.
  await capacity.fill('0.001')
  await page.getByRole('button', { name: 'Revisar cadastro' }).click()
  await expect(capacity).toHaveAttribute('aria-invalid', 'true')
  expect(await capacity.evaluate(input => (input as HTMLInputElement).validity.rangeUnderflow)).toBe(true)
  await expect(page.getByRole('button', { name: 'Salvar cadastro', exact: true })).toHaveCount(0)
  // A rejection from the API lands on the same field.
  await capacity.fill('50')
  await page.getByRole('button', { name: 'Revisar cadastro' }).click()
  await page.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Salvar cadastro', exact: true })).toHaveCount(0)
  await expect(capacity).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText(RANGE_ERROR)).toBeVisible()
})
