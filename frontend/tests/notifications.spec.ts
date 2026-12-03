import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'

const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const event = (kind: string, code: string, minutes: number, more = {}) => ({ kind, code, target_id: `${code}-id`, party: 'Porto Sul Fertilizantes', amount: null, detail: null, created_at: at(minutes), ...more })
const route = 'São Francisco do Sul/SC → Canarana/MT'

test('Notificações: painel no sino, aviso ao chegar, leitura e filtros', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true)
  const feed = [
    event('PROPOSAL_SELECTED', 'PROP-1', 5, { amount: '350000.00', detail: route }),
    event('OPPORTUNITY', 'BID-1', 8, { detail: route }), event('OPPORTUNITY', 'BID-2', 9, { detail: route }),
    event('INVOICE_DIVERGENT', 'FAT-1', 60 * 30, { amount: '12000.00' }),
    event('ISSUE_OPENED', 'PEN-1', 60 * 31, { party: null }),
  ]
  await page.route(/\/api\/v1\/notifications\?/, request => request.fulfill({ json: feed }))
  await page.clock.install()
  await login(page, 'CARRIER')
  const bell = page.getByRole('button', { name: 'Notificações', exact: true })
  const count = page.locator('.notification-count')
  await expect(count).toContainText('5')
  await bell.click()
  const panel = page.getByRole('region', { name: 'Últimas notificações' })
  await expect(panel.getByRole('link', { name: /2 novas oportunidades de frete/ })).toHaveAttribute('href', '/carrier/opportunities')
  await expect(panel.getByRole('link', { name: /Divergência na sua fatura de R\$\s12\.000,00/ })).toHaveAttribute('href', '/carrier/invoices/FAT-1-id')
  await page.screenshot({ path: test.info().outputPath('panel.png') })
  await panel.getByRole('link', { name: /Sua proposta de R\$\s350\.000,00 foi escolhida/ }).click()
  await expect(panel).toHaveCount(0)
  await expect(count).toContainText('4')

  feed.unshift(event('CONTRACT_CREATED', 'CTR-1', 0, { amount: '350000.00' }))
  await page.clock.runFor(31_000)
  await expect(page.locator('.notification-toast')).toContainText('fechado com Porto Sul Fertilizantes')
  await page.screenshot({ path: test.info().outputPath('toast.png') })

  await bell.click(); await panel.getByRole('link', { name: 'Ver todas as notificações' }).click()
  await page.getByRole('button', { name: 'Faturas (1)' }).click()
  await expect(page.locator('.notification-page li')).toHaveCount(1)
  await page.getByRole('button', { name: 'Todas (6)' }).click()
  await page.screenshot({ path: test.info().outputPath('page.png') })
  await page.getByRole('button', { name: 'Marcar todas como lidas' }).click()
  await expect(count).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Não lidas (0)' })).toBeVisible()
})
