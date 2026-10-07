import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'
import type { Audit } from '../src/features/audits/types'

for (const blocked of [true, false]) test(`Auditoria SHIPPER: ${blocked ? 'divergência impeditiva' : 'aprovação explícita e recuperação de erro'}`, async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const audit: Audit = { id: 'audit-1', code: 'AUD-2026-000001', invoice_id: 'invoice-1', invoice_number: 'FAT-2026-000001', carrier_name: 'Transportadora de teste', status: blocked ? 'DIVERGENT' : 'UNDER_REVIEW', charged_value: '52000.00', expected_value: blocked ? null : '52000.00', difference: blocked ? null : '0.00', responsible_name: 'Teste SHIPPER', divergence_count: blocked ? 1 : 0, cte_count: 2, created_at: '2026-10-04T10:00:00Z', approved_at: null, is_latest: true, can_approve: !blocked, items: [{ id: 'item-1', cte_id: 'cte-1', rule: blocked ? 'PRICING_BASIS' : 'VALUE', passed: !blocked, blocking: blocked, description: blocked ? 'Total parcial exige regra contratual explícita.' : 'Frete cobrado comparado ao valor contratual.', expected_value: blocked ? null : '52000.00', actual_value: '52000.00' }] }
  Object.assign(audit.items[0], { classification: 'UNDEFINED_PRICING_BASIS', title: 'Valor não definido para o volume deste CT-e', expected_data: 'Valor acordado para a entrega de 48 t', actual_data: 'O contrato prevê R$ 52.000,00 para 96 t. Este CT-e informa 48 t.', severity: 'HIGH', suggested_responsible_party: 'SHIPPER', resolution_guidance: 'Confira volume e condição contratada antes de reauditar.', impact: 'Impede aprovar a fatura.', contract_id: 'contract-1', cte_number: '900000101', calculation_basis: 'Valor total: R$ 52.000,00; volume contratado: 96 t; volume do CT-e: 48 t.' })
  let runs = 0; let approvals = 0; let started = false
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1', '')
    if (path === '/invoices/invoice-1/audits') {
      if (route.request().method() === 'POST') { runs++; started = true; return route.fulfill({ json: audit }) }
      return route.fulfill({ json: started ? [audit] : [] })
    }
    if (path === '/invoices/invoice-1') return route.fulfill({ json: { id: 'invoice-1', invoice_number: audit.invoice_number, carrier_name: audit.carrier_name, company_name: 'Embarcador de teste', status: 'SUBMITTED', issue_date: '2026-10-04', due_date: '2026-10-16', total_value: audit.charged_value, ctes_total: audit.charged_value, difference: '0.00', cte_count: 2, ctes: [] } })
    if (path === '/audits/audit-1/approve') {
      approvals++; await new Promise(resolve => setTimeout(resolve, 150))
      if (approvals === 1) return route.fulfill({ status: 503, json: { detail: 'Falha temporária' } })
      audit.status = 'APPROVED'; audit.can_approve = false; audit.approved_at = '2026-10-04T11:00:00Z'
      return route.fulfill({ json: audit })
    }
    if (path === '/audits/audit-1') return route.fulfill({ json: audit })
    if (path === '/audits') {
      const items = url.searchParams.has('classification') ? [] : [audit]
      return route.fulfill({ json: { items, total: items.length, page: 1, page_size: 20, summary: { under_review: blocked ? 0 : 1, divergent: blocked ? 1 : 0, approved_month: 0, unknown_impact: blocked ? 1 : 0, financial_impact: '0.00' } } })
    }
    return route.fallback()
  })
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/invoices/invoice-1')
  await page.getByRole('button', { name: 'Iniciar auditoria', exact: true }).click()
  const runReview = page.getByRole('alertdialog', { name: 'Iniciar auditoria?' })
  expect(runs).toBe(0); await expect(runReview).toContainText('R$ 52.000,00')
  await runReview.getByRole('button', { name: 'Executar análise', exact: true }).click()
  await expect(page.getByRole('heading', { name: audit.code })).toBeVisible(); expect(runs).toBe(1)
  const approve = page.getByRole('button', { name: 'Aprovar para pagamento', exact: true })
  if (blocked) {
    await expect(approve).toBeDisabled()
    await expect(page.getByRole('heading', { name: 'Como tratar' })).toBeVisible()
    await expect(page.getByText('O contrato prevê R$ 52.000,00 para 96 t. Este CT-e informa 48 t.', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Gerar pendência', exact: true }).click()
    const issueReview = page.getByRole('alertdialog', { name: 'Gerar pendência' })
    await expect(issueReview.getByLabel('Perfil responsável')).toHaveValue('SHIPPER')
    await issueReview.getByRole('button', { name: 'Voltar e revisar' }).click()
    await expect(page.getByText('Total parcial exige regra contratual explícita.')).toHaveCount(0); expect(approvals).toBe(0)
  } else {
    await approve.click()
    const review = page.getByRole('alertdialog', { name: 'Aprovar fatura para pagamento?' })
    expect(approvals).toBe(0)
    await review.getByRole('button', { name: 'Confirmar aprovação' }).click()
    await expect(review.getByRole('alert')).toBeVisible(); await expect(review).toBeVisible()
    await review.getByRole('button', { name: 'Confirmar aprovação' }).dblclick()
    await expect(review).toHaveCount(0)
    await expect(page.getByText('Aprovada', { exact: true })).toBeVisible(); expect(approvals).toBe(2)
  }
  for (const width of [1600, 1440, 1366, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (blocked) await page.screenshot({ path: `../docs/validation/sprint/audit-detail-${width}.png`, fullPage: true })
  }
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Auditorias', exact: true })).toBeVisible()
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (blocked) await page.screenshot({ path: `../docs/validation/sprint/audits-list-${width}.png`, fullPage: true })
  }
  await page.getByRole('button', { name: 'Filtros', exact: true }).click()
  await page.getByLabel('Classificação da divergência', { exact: true }).selectOption('ROUTE')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByText('Nenhuma auditoria corresponde aos filtros.')).toBeVisible()
  expect(errors).toEqual([])
})

test('CARRIER não acessa as rotas de Auditorias', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true); await mockMasterData(page)
  await login(page, 'CARRIER'); await expect(page).toHaveURL(/\/carrier$/)
  await page.goto('/app/audits'); await expect(page).toHaveURL(/\/carrier$/)
  await expect(page.getByRole('link', { name: 'Auditorias', exact: true })).toHaveCount(0)
})
