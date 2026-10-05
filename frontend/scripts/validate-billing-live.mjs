/** Assisted real-session validation. Passwords stay in the visible browser.
 * No tracing, HAR, token export, mocks or request body logging.
 */
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', headless: false })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
async function openPage(path) {
  for (let attempt = 0; attempt < 15; attempt++) {
    try {
      await page.goto(`http://127.0.0.1:5173${path}`)
      return
    } catch (error) {
      if (!String(error).includes('ERR_CONNECTION_REFUSED') || attempt === 14) throw error
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  }
}
await openPage('/login')
console.log('LOGIN_REQUIRED: entre como Transportadora na janela Chrome. Não envie senha no chat.')
await page.waitForURL('**/carrier', { timeout: 3600000 })
await openPage('/carrier/documents')
console.log('CARRIER_READY: importe os XMLs reais autorizados e confirme os contratos. Depois crie, salve e envie a cobrança em Faturamento.')
await page.waitForURL(/\/carrier\/invoices\/[0-9a-f-]{36}$/, { timeout: 3600000 })
await page.locator('.invoice-detail').getByText('Enviada', { exact: true }).waitFor({ timeout: 3600000 })
const number = await page.locator('.invoice-detail h1').innerText()
if (!/^FAT-\d{4}-\d+$/.test(number)) throw new Error('Detalhe de cobrança enviada não confirmado.')
await mkdir('../docs/validation/sprint', { recursive: true })
await page.screenshot({ path: '../docs/validation/sprint/billing-live-carrier.png', fullPage: true })
await page.getByRole('button', { name: 'Sair', exact: true }).click()
console.log('SHIPPER_LOGIN_REQUIRED: entre como Embarcador na mesma janela.')
await page.waitForURL('**/app', { timeout: 3600000 })
await openPage('/app/invoices')
await page.getByRole('link', { name: number, exact: true }).click()
await page.getByRole('heading', { name: 'CT-es da fatura' }).waitFor()
await page.screenshot({ path: '../docs/validation/sprint/billing-live-shipper.png', fullPage: true })
await writeFile('../docs/validation/sprint/billing-live-result.json', JSON.stringify({ status: 'passed', checkedAt: new Date().toISOString(), invoiceNumber: number, checks: ['CARRIER real session', 'submitted billing', 'SHIPPER real session', 'received billing detail'] }, null, 2))
console.log('PASSED: cobrança enviada e recebida com sessões reais. A importação e o guard devem ser registrados separadamente.')
await browser.close()
