import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

const partners = [
  { id: 'p1', code: 'PAR-000001', name: 'Cooperativa Agro Sul', tax_id: '12.345.678/0001-90', roles: ['CLIENTE'], identity_status: 'CONFIRMED', is_active: true },
  { id: 'p2', code: 'PAR-000002', name: 'Fertilizantes Oeste', tax_id: null, roles: ['FORNECEDOR'], identity_status: 'PENDING', is_active: true },
]
const warehouses = [{ id: 'w1', code: 'ARM-000001', name: 'Armazém Porto', operational_identifier: 'DOCA-3', city: 'Santos', state: 'SP', scheduling_rules: 'Agendar com 24h', supplier_ids: ['p2'], is_active: true }]
const carriers = [{ id: 'c1', name: 'Transportes Rápido', legal_name: 'Transportes Rápido Ltda', tax_id: '98.765.432/0001-10', code: 'TRA-000001', city: 'Curitiba', state: 'PR', coverage_states: ['PR', 'SC', 'SP'], coverage_is_test: false, rntrc: '123456', source_note: 'Cadastro informado pela transportadora.' }]

const pages = [
  ['/app/master-data/partners', 'Cooperativa Agro Sul'],
  ['/app/master-data/warehouses', 'Armazém Porto'],
  ['/app/master-data/locations', null],
  ['/app/master-data/products', null],
  ['/app/master-data/packagings', null],
  ['/app/master-data/units', null],
  ['/app/master-data/vehicle-types', null],
  ['/app/master-data/routes', null],
  ['/app/master-data/carriers', 'Transportes Rápido'],
] as const

test('Cadastros seguem o mesmo padrão de busca, situação e paginação', async ({ page }) => {
  test.setTimeout(120_000)
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  const searches: string[] = []
  await page.route('**/api/v1/operational/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/partners')) return route.fulfill({ json: partners })
    if (path.endsWith('/warehouses')) return route.fulfill({ json: warehouses })
    return route.fulfill({ json: [] })
  })
  const relationship = { proposals: 3, selected_proposals: 1, contracts: 1, active_contracts: 1, ctes: 4, transported_volume: '120.000', invoices: 2, divergent_invoices: 1, last_operation: '2026-11-20' }
  let historyRequests = 0
  await page.route(url => url.pathname.startsWith('/api/v1/carriers'), route => {
    const url = new URL(route.request().url())
    if (url.pathname !== '/api/v1/carriers') return route.fulfill({ json: { ...carriers[0], relationship } })
    const q = url.searchParams.get('q') ?? ''
    searches.push(q)
    if (url.searchParams.get('history_only') === 'true') historyRequests++
    const items = carriers.filter(item => item.name.toLowerCase().includes(q.toLowerCase())).map(item => ({ ...item, relationship }))
    return route.fulfill({ json: { items, total: items.length, page_size: 20 } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)

  for (const [path, sample] of pages) {
    await page.goto(path)
    await expect(page.getByLabel('Buscar cadastro', { exact: true }), path).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/^\d+ registro\(s\)$/), path).toBeVisible()
    if (sample) await expect(page.getByRole('cell', { name: new RegExp(sample) }).first(), path).toBeVisible()
    if (!path.endsWith('carriers')) {
      await expect(page.getByLabel('Situação', { exact: true }), path).toBeVisible()
      if (await page.locator('.md-table tbody tr').count()) await expect(page.locator('.md-table .md-badge--active').first(), path).toBeVisible()
      else await expect(page.getByRole('status').filter({ hasText: 'Nenhum cadastro encontrado.' }), path).toBeVisible()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true)
    await page.screenshot({ path: test.info().outputPath(`${path.split('/').pop()}.png`), fullPage: false })
  }

  // Carrier search runs while typing, like every other registry.
  await page.getByLabel('Buscar cadastro', { exact: true }).fill('inexistente')
  await expect(page.getByRole('status')).toHaveText('Nenhum resultado para a busca.')
  expect(searches).toContain('inexistente')
  await page.getByLabel('Buscar cadastro', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Visualizar Transportes Rápido' }).click()
  await expect(page.getByRole('dialog', { name: 'Detalhes da transportadora' })).toBeVisible()
  const dialog = page.getByRole('dialog', { name: 'Detalhes da transportadora' })
  await expect(dialog.getByText('Histórico com a sua filial')).toBeVisible()
  await expect(dialog.getByText('1 com divergência')).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByText('1 contrato(s) ativo(s)')).toBeVisible()
  await page.getByRole('button', { name: 'Com histórico na filial' }).click()
  await expect.poll(() => historyRequests).toBeGreaterThan(0)
  expect(errors).toEqual([])
})
