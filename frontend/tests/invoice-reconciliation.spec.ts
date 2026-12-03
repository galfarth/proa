import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'

const cte = (id: string, freight: string, expected: string | null, source = 'XML') => ({ id, number: `35260900017${id}`, contract_id: 'contract-1', contract_number: 'CTR-2026-000007', company_name: 'Porto Sul', carrier_name: 'Atlas Cargas', origin: 'Santos/SP', destination: 'Campinas/SP', issue_date: '2026-09-02', freight_value: freight, expected_value: expected, volume: '24.000', unit: 't', document_source: source })
const invoice = {
  id: 'invoice-88', invoice_number: 'FAT-2026-000088', company_name: 'Porto Sul', carrier_name: 'Atlas Cargas', issue_date: '2026-09-02', due_date: '2026-09-12',
  total_value: '54600.00', ctes_total: '54600.00', difference: '0.00', expected_total: '52760.00', divergence: '1840.00', notes: '', submitted_at: '2026-09-02T12:00:00Z', status: 'DIVERGENT', cte_count: 4,
  ctes: [cte('0', '12960.00', '12960.00', 'PROA_GENERATED'), cte('1', '13200.00', '13200.00'), cte('2', '13440.00', '12480.00'), cte('3', '15000.00', '14120.00')],
  audit: { id: 'audit-1', code: 'AUD-2026-000031', status: 'DIVERGENT', created_at: '2026-09-03T10:00:00Z', expected_value: '52760.00', difference: '1840.00', findings: [
    { rule: 'VALUE', title: 'Valor do frete divergente', responsible: 'CARRIER', guidance: 'Confira a condição comercial, volume e valor do CT-e.', documents: ['352609000172', '352609000173'], amount: '1840.00' },
  ] },
}

test('Fatura mostra esperado pelo contrato, divergência por CT-e e o que a auditoria encontrou', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await page.route('**/api/v1/invoices**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/corrections') || path.endsWith('/audits')) return route.fulfill({ json: [] })
    if (path.endsWith(`/${invoice.id}`)) return route.fulfill({ json: invoice })
    return route.fulfill({ json: { items: [invoice], total: 1, page: 1, page_size: 20 } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/app/invoices')
  await expect(page.getByRole('row').filter({ hasText: invoice.invoice_number })).toContainText('R$ 1.840,00')
  await page.getByRole('link', { name: invoice.invoice_number }).click()

  const summary = page.getByRole('region', { name: 'Resumo da fatura' })
  await expect(summary).toContainText('R$ 54.600,00')
  await expect(summary).toContainText('R$ 52.760,00')
  await expect(summary).toContainText('+ R$ 1.840,00')
  await expect(summary.getByRole('status')).toContainText('em relação ao contratado')
  const rows = page.locator('.invoice-ctes tbody tr')
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(0)).toContainText('Gerado pelo PROA')
  await expect(rows.nth(2)).toContainText('+ R$ 960,00')
  await expect(rows.nth(2)).toHaveClass(/invoice-row--bad/)
  await expect(rows.nth(2)).toContainText('Divergente')
  await expect(rows.nth(0)).toHaveClass(/invoice-row--ok/)
  await expect(rows.nth(0)).toContainText('Conforme')
  const checks = page.getByRole('list', { name: 'Pré-auditoria' })
  await expect(checks).toContainText('2 divergência(s) de valor')
  await expect(checks).toContainText('Soma documental confere')
  await expect(page.getByRole('link', { name: 'AUD-2026-000031' })).toBeVisible()
  await expect(page.locator('.invoice-findings').getByText('Valor do frete divergente')).toBeVisible()
  await expect(page.getByText('Responsável pela regularização: Transportadora')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: test.info().outputPath('invoice-detail-1440.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 900 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})
