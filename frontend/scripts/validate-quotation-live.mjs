/** Assisted E2E: passwords are typed by the operator in Chrome, never read here.
 * No HTTP interception, tracing, HAR, storage export or request logging.
 * Creates four named private catalog entries and one demand/Bid/proposal.
 * Requires PROA_E2E_SHIPPER_EMAIL and PROA_E2E_CARRIER_EMAIL; passwords remain manual.
 * Run from frontend: node scripts/validate-quotation-live.mjs
 */
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../docs/validation/demands-bids/', import.meta.url))
const shipperEmail = process.env.PROA_E2E_SHIPPER_EMAIL
const carrierEmail = process.env.PROA_E2E_CARRIER_EMAIL
if (!shipperEmail || !carrierEmail) throw new Error('Configure PROA_E2E_SHIPPER_EMAIL e PROA_E2E_CARRIER_EMAIL, sem senhas.')
const marker = `E2E-${Date.now()}`
const productName = `Validação E2E — ${marker}`
const browser = await chromium.launch({ channel: 'chrome', headless: false })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(20000)
const base = 'http://127.0.0.1:5173'
const day = offset => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10) }
async function login(role, email) {
  await page.goto(`${base}/login`)
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).focus()
  console.log(`ACTION: faça login como ${role} na janela Chrome aberta. Não envie a senha no chat.`)
  await page.waitForURL(`${base}/${role === 'SHIPPER' ? 'app' : 'carrier'}`, { timeout: 1200000 })
  console.log(`OK: login real ${role}.`)
}
async function capture(role, name) {
  await mkdir(`${root}/${role}`, { recursive: true })
  await page.screenshot({ path: `${root}/${role}/live-${name}.png`, fullPage: true })
}
async function createCatalog(label, code, name) {
  const field = page.getByRole('combobox', { name: label, exact: false })
  await field.fill(name)
  await page.getByRole('button', { name: 'Cadastrar novo…', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Código', { exact: false }).fill(code)
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await field.press('Tab')
}
try {
  await login('SHIPPER', shipperEmail)
  await page.goto(`${base}/app/demands/new`)
  await createCatalog('Produto', `${marker}-P`, productName)
  await createCatalog('Origem', `${marker}-O`, `Joinville/SC — ${marker}`)
  await createCatalog('Destino', `${marker}-D`, `Itajaí/SC — ${marker}`)
  await createCatalog('Embalagem / tipo de carga', `${marker}-E`, `Big Bag — ${marker}`)
  await page.getByRole('combobox', { name: /Unidade/ }).fill('TON')
  await page.getByRole('option', { name: /^TON •/ }).click()
  await page.getByRole('combobox', { name: /Unidade/ }).press('Tab')
  for (const [label, value] of [['Volume total', '96'], ['Carregamento — início', day(10)], ['Carregamento — fim', day(11)]]) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Avançar', exact: true }).click()
  await page.getByLabel('Prazo para propostas (horário local)').fill(`${day(2)}T18:00`)
  await page.getByLabel('Condição de pagamento', { exact: true }).fill('30 dias — teste de desenvolvimento')
  await page.getByRole('button', { name: 'Avançar', exact: true }).click()
  await page.getByRole('checkbox', { name: /PROA Desenvolvimento — Transportadora/ }).check()
  await page.getByRole('button', { name: 'Publicar Bid', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'Bid publicado' }).waitFor()
  const demandUrl = page.url()
  await capture('shipper', 'published')
  console.log('OK: demanda e Bid publicados na API real.')
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.waitForURL(`${base}/login`)
  await login('CARRIER', carrierEmail)
  await page.goto(`${base}/carrier/opportunities`)
  await page.getByLabel('Buscar', { exact: true }).fill(productName)
  await page.getByRole('link', { name: 'Ver detalhes', exact: true }).first().click()
  await capture('carrier', 'opportunity')
  await page.getByRole('link', { name: 'Enviar proposta', exact: true }).click()
  for (const [label, value] of [['Valor total do frete (R$)', '51840'], ['Capacidade disponível (t)', '96'], ['Validade da proposta', day(7)], ['Disponibilidade para carregamento', day(10)]]) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Avançar', exact: true }).click()
  await page.getByRole('button', { name: 'Avançar', exact: true }).click()
  await page.getByRole('button', { name: 'Enviar proposta', exact: true }).click()
  await page.waitForURL(`${base}/carrier/proposals`)
  await page.locator('.quote-table tbody tr').first().waitFor()
  await page.reload()
  await page.locator('.quote-table tbody tr').first().waitFor()
  await capture('carrier', 'proposal-persisted')
  console.log('OK: proposta enviada; sessão e consulta persistiram após F5.')
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.waitForURL(`${base}/login`)
  await login('SHIPPER', shipperEmail)
  await page.goto(`${demandUrl}/proposals`)
  await page.locator('.quote-proposal-card').filter({ hasText: '51.840,00' }).waitFor()
  await capture('shipper', 'received')
  await writeFile(`${root}/live-result.json`, JSON.stringify({ status: 'passed', checkedAt: new Date().toISOString(), demandPath: new URL(demandUrl).pathname, authentication: 'Supabase Auth real; manual private password entry', data: 'FastAPI + remote PostgreSQL; no mocks', checks: ['SHIPPER login', 'create demand', 'publish bid', 'logout', 'CARRIER login', 'view opportunity', 'submit proposal', 'own proposals', 'F5', 'logout', 'SHIPPER login', 'received proposal'] }, null, 2) + '\n')
  console.log('PASS: fluxo ponta a ponta com Auth, FastAPI e PostgreSQL reais.')
} catch (error) {
  console.log(`Não concluído. Categoria: ${error.name}. Nenhuma credencial foi registrada.`)
  process.exitCode = 1
} finally { await context.close(); await browser.close() }
