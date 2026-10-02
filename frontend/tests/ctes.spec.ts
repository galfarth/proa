import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'
for (const carrier of [false, true]) test(`CT-es ${carrier ? 'CARRIER' : 'SHIPPER'}: registro, consulta e filtros`, async ({ page }) => {
  const role = carrier ? 'CARRIER' : 'SHIPPER'; const base = carrier ? '/carrier/documents' : '/app/ctes'
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  const contract = { id: 'contract-1', contract_number: 'CTR-DEV-001', carrier_name: 'Transportadora Teste', status: 'ACTIVE', origin: 'Joinville/SC', destination: 'Itajaí/SC', remaining_volume: '96.000', unit: 't' }
  const row = { id: 'cte-1', contract_id: contract.id, contract_number: contract.contract_number, carrier_name: contract.carrier_name, company_name: 'Embarcador Teste', access_key: null, number: 'DEV-01', series: '1', issue_date: '2026-12-20', origin: contract.origin, destination: contract.destination, volume: '48.000', freight_value: '26000.00', unit: 't', status: 'REGISTERED', validation_status: 'PENDING', has_divergence: false }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1', '')
    if (path === '/contracts') return route.fulfill({ json: { items: [contract], total: 1, page: 1, page_size: 20 } })
    if (path === '/contracts/contract-1') return route.fulfill({ json: contract })
    if (path === '/ctes' && route.request().method() === 'POST') { expect(route.request().postDataJSON().contract_id).toBe('contract-1'); return route.fulfill({ json: row }) }
    if (path === '/ctes') { const items = url.searchParams.get('has_divergence') === 'true' ? [] : [row]; return route.fulfill({ json: { items, total: items.length, page: 1, page_size: 20 } }) }
    if (path === '/ctes/cte-1') return route.fulfill({ json: row })
    return route.fallback()
  })
  await login(page, role); await expect(page).toHaveURL(new RegExp(`${carrier ? '/carrier' : '/app'}$`)); await page.goto(base)
  if (!carrier) {
    await page.getByRole('link', { name: 'Cadastrar CT-e' }).click()
    await page.getByLabel('Contrato', { exact: true }).selectOption('contract-1')
    await page.getByLabel('Número', { exact: true }).fill('DEV-01')
    await page.getByLabel('Data de emissão').fill('2026-12-20')
    await page.getByLabel('Volume transportado').fill('48')
    await page.getByLabel('Valor do frete (R$)', { exact: true }).fill('26000')
    await page.getByRole('button', { name: 'Salvar CT-e' }).click()
  } else { await expect(page.getByRole('link', { name: 'Cadastrar CT-e' })).toHaveCount(0); await page.getByRole('link', { name: 'CT-e DEV-01' }).click() }
  await expect(page.getByRole('heading', { name: 'CT-e DEV-01' })).toBeVisible()
  await page.reload(); await expect(page.getByText('Aguardando auditoria', { exact: false })).toBeVisible()
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.screenshot({ path: `../docs/validation/sprint/ctes-${role}-detail.png`, fullPage: true })
  await page.getByRole('link', { name: 'Voltar', exact: true }).click(); await expect(page.getByRole('heading', { name: carrier ? 'Documentos' : 'CT-es', exact: true })).toBeVisible(); await expect(page.getByRole('link', { name: 'CT-e DEV-01' })).toBeVisible()
  for (const width of [1600, 1366, 1024, 768]) { await page.setViewportSize({ width, height: 1000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (width === 1600) await page.screenshot({ path: `../docs/validation/sprint/ctes-${role}-list.png`, fullPage: true }) }
  await page.getByRole('button', { name: 'Filtros', exact: true }).click()
  await page.getByLabel('Divergência', { exact: true }).selectOption('true')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByText('Nenhum documento encontrado.')).toBeVisible()
})
