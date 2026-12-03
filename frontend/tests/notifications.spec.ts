import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'

test('Notificações: contador no sino, central agrupada e itens vistos ao abrir', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true)
  const event = { target_id: 'invoice-1', party: 'Embarcador de teste', detail: null }
  await page.route(/\/api\/v1\/notifications\?/, route => route.fulfill({ json: [
    { ...event, kind: 'INVOICE_DIVERGENT', code: 'FAT-1', amount: '12000.00', created_at: '2026-07-02T15:00:00Z' },
    { ...event, kind: 'PROPOSAL_SELECTED', target_id: 'bid-1', code: 'PROP-1', amount: '350000.00', created_at: '2026-07-01T15:00:00Z' },
  ] }))
  await login(page, 'CARRIER')
  const bell = page.getByRole('button', { name: 'Notificações', exact: true })
  await expect(bell).toContainText('2')
  await bell.click()
  await expect(page.getByRole('link', { name: /Divergência na sua fatura/ })).toHaveAttribute('href', '/carrier/invoices/invoice-1')
  await expect(page.getByRole('link', { name: /Sua proposta foi selecionada/ })).toHaveAttribute('href', '/carrier/opportunities/bid-1')
  await expect(page.locator('.notification-count')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('link', { name: /Divergência na sua fatura/ })).toBeVisible()
  await expect(page.locator('.notification-count')).toHaveCount(0)
})
