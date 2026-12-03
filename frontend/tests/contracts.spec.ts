import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { bid, demand, mockQuotation, proposal } from './quotation-fixtures'
import type { Contract } from '../src/features/contracts/types'
for (const carrier of [false, true]) test(`Contratos ${carrier ? 'CARRIER' : 'SHIPPER'}: fluxo, persistência e filtros`, async ({ page }) => {
  const role = carrier ? 'CARRIER' : 'SHIPPER'; const base = carrier ? '/carrier' : '/app'
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  let contract: Contract = { id: 'contract-1', contract_number: 'CTR-2026-TESTE', company_id: demand.company_id, branch_id: demand.branch_id, carrier_company_id: proposal.carrier_company_id, demand_id: demand.id, bid_id: bid.id, proposal_id: proposal.id, bid_selection_id: 'selection-1', company_name: demand.company_name, carrier_name: proposal.carrier_name, origin: demand.origin, destination: demand.destination, product: demand.product, product_id: null, unit: 't', pricing_basis: 'TOTAL', contracted_volume: '96.000', consumed_volume: '0.000', remaining_volume: '96.000', freight_value: '51840.00', price_per_ton: '540.00', valid_from: '2026-12-20', valid_until: '2026-12-21', status: 'DRAFT', notes: '', cancellation_reason: '', commercial_snapshot: { payment_terms: '30 dias', loading_availability: '2026-12-20', validity_date: '2026-12-23', vehicle_type: 'Carreta' } }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1', '')
    if (path === `/bids/${bid.id}/selection`) return route.fulfill({ json: { active: { id: 'selection-1', decision_snapshot: { carrier_name: proposal.carrier_name, freight_value: '51840' }, selected_at: new Date().toISOString() }, history: [{ id: 'selection-1', decision_snapshot: { carrier_name: proposal.carrier_name, freight_value: '51840' }, selected_at: new Date().toISOString(), justification: 'Teste' }], can_reverse: true } })
    if (path === '/selections/selection-1/contract') return route.fulfill({ json: contract })
    if (path === '/contracts') { const items = url.searchParams.get('route') === 'INEXISTENTE' ? [] : [contract]; return route.fulfill({ json: { items, total: items.length, page: 1, page_size: 20, counts: {} } }) }
    if (path.startsWith('/contracts/')) {
      if (path.endsWith('/activate')) contract = { ...contract, status: 'COMPLETED' }
      if (path.endsWith('/cancel')) contract = { ...contract, status: 'CANCELLED', cancellation_reason: route.request().postDataJSON().reason }
      if (route.request().method() === 'PATCH') contract = { ...contract, ...route.request().postDataJSON() }
      return route.fulfill({ json: contract })
    }
    return route.fallback()
  })
  await login(page, role); await expect(page).toHaveURL(new RegExp(`${base}$`))
  if (!carrier) {
    await page.goto(`/app/demands/${demand.id}`)
    await page.getByRole('button', { name: 'Preparar contratação' }).click()
    await expect(page).toHaveURL(/\/contracts\/contract-1$/)
    await page.getByRole('button', { name: 'Editar vigência' }).click()
    await page.getByLabel('Vigência — fim', { exact: true }).fill('2026-12-25')
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
    await page.getByRole('button', { name: 'Ativar contrato' }).click()
    await expect(page.getByText(/o PROA gera o CT-e operacional/)).toBeVisible()
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
    await expect(page.getByText('Concluído', { exact: true })).toBeVisible()
  } else { await page.goto(`${base}/contracts/contract-1`); await expect(page.getByRole('heading', { name: contract.contract_number })).toBeVisible(); await expect(page.getByRole('button', { name: 'Ativar contrato' })).toHaveCount(0) }
  await page.reload(); await expect(page.getByRole('heading', { name: contract.contract_number })).toBeVisible()
  await page.getByRole('progressbar', { name: 'Volume realizado' }).hover()
  await expect(page.getByRole('tooltip')).toHaveText('Volume realizado: 0 de 96 t')
  await page.getByRole('button', { name: 'Volume realizado: 0 de 96 t' }).focus()
  await expect(page.getByRole('tooltip')).toBeVisible()

  await page.setViewportSize({ width: 1600, height: 1000 }); await page.screenshot({ path: `../docs/validation/sprint/contracts-${role}-detail.png`, fullPage: true })
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await expect(page.getByRole('link', { name: contract.contract_number })).toBeVisible()
  for (const width of [1600, 1366, 1024, 768]) { await page.setViewportSize({ width, height: 1000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (width === 1600) await page.screenshot({ path: `../docs/validation/sprint/contracts-${role}-list.png`, fullPage: true }) }
  await page.getByRole('button', { name: 'Filtros', exact: true }).click()
  await page.getByLabel('Rota', { exact: true }).fill('INEXISTENTE')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByText(/Nenhum contrato encontrado/)).toBeVisible()
})
