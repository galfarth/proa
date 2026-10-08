import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { bid, demand, mockQuotation, proposal } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'
for (const carrier of [false, true]) test(`Visual 2 — ${carrier ? 'CARRIER' : 'SHIPPER'}: navegação e páginas`, async ({ page }) => {
  const role = carrier ? 'CARRIER' : 'SHIPPER', base = carrier ? '/carrier' : '/app'
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  const contract = { ...demand, id: 'contract-1', contract_number: 'CTR-2026-000001', carrier_name: proposal.carrier_name, bid_id: bid.id, demand_id: demand.id, pricing_basis: 'TOTAL', contracted_volume: '96.000', consumed_volume: '48.000', remaining_volume: '48.000', freight_value: '51840.00', price_per_ton: '540.00', valid_from: '2026-10-01', valid_until: '2026-12-21', status: 'ACTIVE', notes: '', cancellation_reason: '', commercial_snapshot: { payment_terms: '30 dias após entrega', vehicle_type: 'Carreta', validity_date: '2026-12-20', loading_availability: '2026-12-20' } }
  const cte = { id: 'cte-1', contract_id: contract.id, contract_number: contract.contract_number, carrier_name: proposal.carrier_name, company_name: demand.company_name, access_key: '35261012345678000123570010000001231000001234', number: '0000123', series: '1', issue_date: '2026-10-07', origin: demand.origin, destination: demand.destination, volume: '48.000', freight_value: '25920.00', unit: 't', status: 'REGISTERED', validation_status: 'DIVERGENT', has_divergence: true }
  const invoice = { id: 'invoice-1', invoice_number: 'FAT-2026-000001', company_name: demand.company_name, carrier_name: proposal.carrier_name, issue_date: '2026-10-07', due_date: '2026-10-20', total_value: '25920.00', ctes_total: '25920.00', difference: '0.00', status: 'UNDER_AUDIT', cte_count: 1, ctes: [cte], notes: '', submitted_at: '2026-10-07T10:00:00Z' }
  const context = { classification: 'UNDEFINED_PRICING_BASIS', title: 'Condição comercial requer revisão', expected_data: 'Valor acordado para a entrega de 48 t', actual_data: 'Contrato de 96 t; documento informa entrega parcial.', severity: 'HIGH', suggested_responsible_party: 'SHIPPER', resolution_guidance: 'Confira a condição contratada e regularize o documento antes de reauditar.', impact: 'Impede aprovar a fatura.', contract_id: contract.id, cte_number: cte.number, calculation_basis: 'Valor total contratado para 96 t.' }
  const audit = { id: 'audit-1', code: 'AUD-2026-000001', invoice_id: invoice.id, invoice_number: invoice.invoice_number, carrier_name: proposal.carrier_name, status: 'DIVERGENT', charged_value: invoice.total_value, expected_value: null, difference: null, responsible_name: 'Equipe de operações', divergence_count: 1, cte_count: 1, created_at: '2026-10-07T10:00:00Z', approved_at: null, is_latest: true, can_approve: false, items: [{ ...context, id: 'item-1', cte_id: cte.id, rule: 'PRICING_BASIS', passed: false, blocking: true, description: context.title, expected_value: null, actual_value: invoice.total_value }] }
  const issue = { id: 'issue-1', code: 'PEN-2026-000001', audit_id: audit.id, audit_item_id: 'item-1', invoice_id: invoice.id, invoice_number: invoice.invoice_number, cte_id: cte.id, source_type: 'AUDIT', category: 'UNDEFINED_PRICING_BASIS', title: context.title, description: context.actual_data, context, status: 'OPEN', severity: 'HIGH', responsible_party: role, responsible_name: null, due_date: '2026-10-10', created_at: '2026-10-07', resolved_at: null, resolution: '', can_manage: true, events: [] }
  const collection = (items: unknown[]) => ({ items, total: items.length, page: 1, page_size: 20, counts: {} })
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/contracts') return route.fulfill({ json: collection([contract]) })
    if (path === '/contracts/contract-1') return route.fulfill({ json: contract })
    if (path === '/ctes') return route.fulfill({ json: collection([cte]) })
    if (path === '/cte-imports') return route.fulfill({ json: [] })
    if (path === '/ctes/cte-1') return route.fulfill({ json: cte })
    if (path === '/invoices') return route.fulfill({ json: collection([invoice]) })
    if (path === '/invoices/invoice-1') return route.fulfill({ json: invoice })
    if (path === '/invoices/invoice-1/audits') return route.fulfill({ json: [audit] })
    if (path === '/audits') return route.fulfill({ json: { ...collection([audit]), summary: { under_review: 0, divergent: 1, approved_month: 0, unknown_impact: 1, financial_impact: '0.00' } } })
    if (path === '/audits/audit-1') return route.fulfill({ json: audit })
    if (path === '/issues') return route.fulfill({ json: { ...collection([issue]), summary: { critical: 0, due_today: 0, in_progress: 0 } } })
    if (path === '/issues/issue-1') return route.fulfill({ json: issue })
    return route.fallback()
  })
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await login(page, role); await expect(page).toHaveURL(new RegExp(`${base}$`))
  const pages = carrier ? [[base, 'dashboard'], [base + '/proposals', 'propostas'], [base + '/contracts/contract-1', 'contrato'], [base + '/documents', 'documentos'], [base + '/invoices', 'faturamento'], [base + '/issues/issue-1', 'pendencia']] : [[base, 'dashboard'], [base + '/demands', 'demandas'], [base + `/demands/${demand.id}/proposals`, 'propostas'], [base + '/contracts/contract-1', 'contrato'], [base + '/ctes', 'ctes'], [base + '/invoices/invoice-1', 'fatura'], [base + '/audits/audit-1', 'auditoria'], [base + '/issues/issue-1', 'pendencia'], [base + '/master-data/products', 'cadastro']]
  for (const [path, name] of pages) {
    await page.goto(path); await expect(page.locator('main h1')).toBeVisible(); await expect(page.locator('.proa-skeleton')).toHaveCount(0)
    for (const width of [1600, 1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 }); await page.evaluate(() => document.fonts.ready); await expect(page.locator('.app-shell')).toHaveCount(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.evaluate(() => new Promise<void>(resolve => { window.scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(() => resolve())) }))
      if (width === 1600 || name === 'dashboard') await page.screenshot({ path: `../docs/validation/visual-2/${role}-${name}${width === 1600 ? '' : `-${width}`}.png`, fullPage: false, animations: 'disabled' })
    }
  }
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.getByRole('button', { name: 'Recolher menu', exact: true }).click()
  await page.getByRole('button', { name: 'Operação', exact: true }).click()
  const popover = page.getByRole('region', { name: 'Operação', exact: true }); await expect(popover).toBeVisible()
  await expect(popover.getByRole('link', { name: 'Contratos', exact: true })).toBeVisible(); await page.keyboard.press('Escape'); await expect(popover).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Filtros ativos: remoção individual e limpar preservam a busca', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true)
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/demands?q=KCL&status=QUOTATION&origin=Campo')
  await page.getByRole('button', { name: 'Remover filtro Status', exact: true }).click()
  await expect(page).not.toHaveURL(/status=/); await expect(page).toHaveURL(/q=KCL/)
  await page.getByRole('button', { name: 'Limpar tudo', exact: true }).click()
  await expect(page).toHaveURL(/demands\?q=KCL$/)
  await expect(page.getByRole('link', { name: demand.code, exact: true })).toBeVisible()
})
