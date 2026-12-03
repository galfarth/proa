import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { carrierCompany, mockQuotation } from './quotation-fixtures'
for (const carrier of [false, true]) test(`CT-es ${carrier ? 'CARRIER' : 'SHIPPER'}: registro, consulta e filtros`, async ({ page }) => {
  const role = carrier ? 'CARRIER' : 'SHIPPER'; const base = carrier ? '/carrier/documents' : '/app/ctes'
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  const contract = { id: 'contract-1', contract_number: 'CTR-DEV-001', carrier_name: 'Transportadora Teste', status: 'ACTIVE', origin: 'Joinville/SC', destination: 'Itajaí/SC', remaining_volume: '96.000', unit: 't' }
  const row = { id: 'cte-1', contract_id: contract.id, contract_number: contract.contract_number, carrier_name: contract.carrier_name, company_name: 'Embarcador Teste', access_key: null, number: 'DEV-01', series: '1', issue_date: '2026-12-20', origin: contract.origin, destination: contract.destination, volume: '48.000', freight_value: '26000.00', unit: 't', status: 'REGISTERED', validation_status: 'PENDING', has_divergence: false }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1', '')
    if (path === '/cte-imports') return route.fulfill({ json: [] })
    if (path === '/contracts') return route.fulfill({ json: { items: [contract], total: 1, page: 1, page_size: 20 } })
    if (path === '/contracts/contract-1') return route.fulfill({ json: contract })
    if (path === '/ctes' && route.request().method() === 'POST') { expect(route.request().postDataJSON().contract_id).toBe('contract-1'); return route.fulfill({ json: row }) }
    if (path === '/ctes') { const items = url.searchParams.get('has_divergence') === 'true' ? [] : [row]; return route.fulfill({ json: { items, total: items.length, page: 1, page_size: 20 } }) }
    if (path === '/ctes/cte-1') return route.fulfill({ json: { ...row, contract_status: 'ACTIVE', contract_terms: { product: 'KCL', packaging: 'Big Bag 1.000 kg', vehicle_type: 'Carreta 5 eixos', pricing_basis: 'PER_TON', price_per_ton: '541.67' }, contracted_volume: '96.000', vehicle: { index: 2, count: 4, capacity_t: '27', capacity_source: 'carga típica do tipo de veículo contratado' }, contracted_freight: '52000.00', expected_value: '26000.16', documented_volume: '48.000', invoice: { id: 'inv-1', invoice_number: 'FAT-2026-000009', status: 'UNDER_AUDIT', due_date: '2027-01-20' } } })
    return route.fallback()
  })
  await login(page, role); await expect(page).toHaveURL(new RegExp(`${carrier ? '/carrier' : '/app'}$`)); await page.goto(base)
  await expect(page.getByRole('link', { name: 'Cadastrar CT-e' })).toHaveCount(0); await page.getByRole('link', { name: 'CT-e DEV-01' }).click()
  await expect(page.getByRole('heading', { name: 'CT-e DEV-01' })).toBeVisible()
  await page.reload(); await expect(page.getByText('Aguardando conferência', { exact: false }).first()).toBeVisible()
  // Load, contract and billing context of the CT-e.
  await expect(page.getByText('Carreta 5 eixos')).toBeVisible()
  await expect(page.getByText('Veículo 2 de 4 do contrato')).toBeVisible()
  await expect(page.getByRole('row', { name: /^Por tonelada/ })).toHaveText(/R\$\s541,67\/t.*R\$\s541,67\/t.*Sem diferença/)
  await expect(page.getByRole('row', { name: /^Frete deste CT-e/ })).toHaveText(/26\.000,16.*26\.000,00.*− R\$\s0,16/)
  await expect(page.getByRole('note')).toContainText('cargas de até 27 t (carga típica do tipo de veículo contratado)')
  await expect(page.getByRole('progressbar', { name: 'Volume documentado no contrato' })).toHaveAttribute('aria-valuenow', '50')
  await expect(page.getByRole('link', { name: 'FAT-2026-000009', exact: true })).toHaveAttribute('href', `${carrier ? '/carrier' : '/app'}/invoices/inv-1`)
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.screenshot({ path: `../docs/validation/sprint/ctes-${role}-detail.png`, fullPage: true })
  await page.getByRole('link', { name: 'Voltar', exact: true }).click(); await expect(page.getByRole('heading', { name: carrier ? 'Documentos' : 'CT-es', exact: true })).toBeVisible(); await expect(page.getByRole('link', { name: 'CT-e DEV-01' })).toBeVisible()
  for (const width of [1600, 1366, 1024, 768]) { await page.setViewportSize({ width, height: 1000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (width === 1600) await page.screenshot({ path: `../docs/validation/sprint/ctes-${role}-list.png`, fullPage: true }) }
  await page.getByRole('button', { name: 'Filtros', exact: true }).click()
  await page.getByLabel('Divergência', { exact: true }).selectOption('true')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByText('Nenhum documento encontrado.')).toBeVisible()
})

test('Importação CARRIER: encontra contrato da transportadora e revisa associação', async ({ page }) => {
  await mockAuth(page, 'CARRIER')
  await mockQuotation(page, 'CARRIER', true)
  await mockMasterData(page)
  const contract = { id: 'contract-1', contract_number: 'CTR-TEST-01', company_name: 'Embarcador Teste', status: 'ACTIVE', origin: 'Joinville/SC', destination: 'Itajaí/SC' }
  const imported = { id: 'import-1', filename: 'teste.xml', status: 'PENDING_ASSOCIATION', error: '', cte_id: null as string | null, parsed: { number: 'TEST-01', freight_value: '10.00', volume: '10.000', origin: contract.origin, destination: contract.destination, issue_date: '2026-10-05' } }
  let associations = 0
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/contracts') {
      const matches = url.searchParams.get('carrier_company_id') === carrierCompany && !url.searchParams.has('company_id')
      return route.fulfill({ json: { items: matches ? [contract] : [], total: matches ? 1 : 0, page: 1, page_size: 100 } })
    }
    if (path === '/cte-imports') return route.fulfill({ json: [imported] })
    if (path === '/cte-imports/import-1/associate') {
      expect(route.request().postDataJSON()).toEqual({ contract_id: contract.id })
      associations++
      imported.status = 'IMPORTED'
      imported.cte_id = 'cte-1'
      return route.fulfill({ json: imported })
    }
    if (path === '/ctes') return route.fulfill({ json: { items: [], total: 0, page: 1, page_size: 20 } })
    return route.fallback()
  })
  await login(page, 'CARRIER')
  await expect(page).toHaveURL(/\/carrier$/)
  await page.goto('/carrier/documents')
  await page.getByRole('button', { name: 'Associar contrato', exact: true }).click()
  await page.getByLabel('Contrato', { exact: true }).selectOption(contract.id)
  await page.getByRole('button', { name: 'Revisar associação' }).click()
  const review = page.getByRole('alertdialog', { name: 'Confirmar associação' })
  await expect(review).toContainText(contract.contract_number)
  expect(associations).toBe(0)
  await review.getByRole('button', { name: 'Associar CT-e', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Ver CT-e' })).toBeVisible()
  expect(associations).toBe(1)
})
