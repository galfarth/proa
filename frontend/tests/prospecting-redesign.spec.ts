import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation, demand, bid } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

const carriers = ['Regional fixture', 'Transportes fixture'].map((name, index) => ({
  carrier_company_id: `carrier-${index}`, carrier_name: name, legal_name: `${name} Ltda`, tax_id: '12.345.678/0001-90', city: 'Joinville', state: 'SC',
  coverage_states: ['SC', 'MT'], historical_capacity: null, declared_capacity: null, routes: [], proposal_count: 0, contract_count: 0,
  explanation: 'SC, MT', availability_note: 'Disponibilidade atual não confirmada.', can_invite: true,
  unconfirmed_criteria: ['Produto não confirmado', 'Disponibilidade na data não confirmada'],
  evidence: [{ kind: 'DECLARED_COVERAGE', label: 'Cobertura declarada', detail: 'SC, MT' }],
  limitations: ['Cobertura por UF não comprova atendimento ao município ou à rota.'],
}))

test('prospecção preenche operação, mostra evidências e trata convites parciais', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true)
  const catalogs = await mockMasterData(page)
  const operation = { ...demand, bids: [bid], product_id: catalogs.products[0].id, minimum_vehicle_capacity_t: '37.000' }
  await page.route('**/api/v1/demands?**', route => route.fulfill({ json: { items: [operation], total: 1 } }))
  let lastQuery = new URLSearchParams()
  await page.route('**/api/v1/prospecting?**', route => {
    lastQuery = new URL(route.request().url()).searchParams
    return route.fulfill({ json: { items: carriers, total: 2, summary: { with_history: 0, with_coverage: 2, with_declared_capacity: 0 }, page_size: 20 } })
  })
  const invited: string[] = []
  await page.route('**/api/v1/bids/*/invitations', route => {
    const id = route.request().postDataJSON().carrier_company_id
    invited.push(id)
    return route.fulfill(id === 'carrier-0' ? { json: { created: true } } : { status: 409, json: { detail: 'Fixture conflict' } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/prospecting')
  await page.getByLabel('Carregar dados da operação').selectOption(operation.id)
  await expect(page.getByLabel('UF de origem')).toHaveValue('SC')
  await expect(page.getByLabel('UF de destino')).toHaveValue('MT')
  await expect(page.getByLabel('Bid para convite')).toHaveValue(bid.id)
  await page.getByText('Refinar por município, produto, veículo e capacidade', { exact: true }).click()
  await expect(page.getByLabel('Capacidade mínima por veículo (t)')).toHaveValue('37.000')
  await expect(page.getByLabel('Disponibilidade registrada')).toHaveValue(operation.loading_date)
  await expect.poll(() => lastQuery.get('include_unconfirmed')).toBe('true')
  expect(lastQuery.get('capacity_min')).toBe('37.000')
  await expect(page.getByText('96.000')).toHaveCount(0)
  await page.getByText('Refinar por município, produto, veículo e capacidade', { exact: true }).click()
  const results = page.getByRole('region', { name: 'Resultados da prospecção' })
  await results.getByRole('button', { name: 'Ver evidências' }).first().click()
  const detail = page.getByRole('dialog', { name: 'Evidências da transportadora' })
  await expect(detail).toContainText('Cobertura por UF não comprova atendimento')
  await expect(detail).toContainText('12.345.678/0001-90')
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../docs/validation/prospecting-20261030/search-${width}.png`, fullPage: false })
    await results.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../docs/validation/prospecting-20261030/results-${width}.png`, fullPage: false })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const item of carriers) await page.getByLabel(`Selecionar ${item.carrier_name}`).check()
  await page.getByRole('button', { name: 'Convidar selecionadas (2)' }).click()
  await expect(page.getByRole('alertdialog')).toContainText(bid.code)
  expect(invited).toHaveLength(0)
  await page.getByRole('button', { name: 'Registrar convites' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Regional fixture: Convite registrado.' })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'Transportes fixture:' })).toBeVisible()
  expect(invited).toEqual(['carrier-0', 'carrier-1'])
  await expect(page.getByLabel('Selecionar Regional fixture')).toBeDisabled()
  await expect(page.getByLabel('Selecionar Transportes fixture')).toBeChecked()
  await page.getByLabel('UF de destino').selectOption('GO')
  await expect(page.getByRole('button', { name: 'Convidar selecionadas (0)' })).toBeDisabled()
  await expect(page.getByRole('status').filter({ hasText: 'Critérios alterados' })).toBeVisible()
  await page.getByRole('button', { name: 'Buscar transportadoras' }).click()
  await expect.poll(() => lastQuery.get('destination_state')).toBe('GO')
  expect(errors).toEqual([])
})

test('prospecção preserva erro de API, permite tentar novamente e não mantém resultados antigos', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  let fail = false
  await page.route('**/api/v1/prospecting?**', route => route.fulfill(fail ? { status: 503, json: { detail: 'Unavailable fixture' } } : { json: { items: carriers, total: 2 } }))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/prospecting')
  await expect(page.getByText('Regional fixture', { exact: true })).toBeVisible()
  fail = true
  await page.getByLabel('Buscar transportadora').fill('Other')
  await page.getByRole('button', { name: 'Buscar transportadoras' }).click()
  await expect(page.getByText('Regional fixture', { exact: true })).toHaveCount(0)
  const results = page.getByRole('region', { name: 'Resultados da prospecção' })
  await expect(results.getByRole('alert')).toBeVisible()
  fail = false
  await results.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByText('Regional fixture', { exact: true })).toBeVisible()
})
