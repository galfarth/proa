/// <reference types="node" />
import { expect, test } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation, bid, demand } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

const token = randomUUID()
let server: ChildProcess | undefined
test.beforeAll(async () => {
  const backend = resolve('../backend')
  server = spawn(resolve(backend, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'), ['-m', 'tests.direct_contract_demo_server'], { cwd: backend, env: { ...process.env, PROA_DIRECT_TEST_TOKEN: token }, stdio: 'pipe' })
  let stderr = ''; server.stderr?.on('data', chunk => { stderr += String(chunk) })
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(stderr)
    if (await fetch('http://127.0.0.1:8767/test-health').then(r => r.ok).catch(() => false)) return
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`Backend did not start: ${stderr}`)
})
test.afterAll(() => server?.kill('SIGTERM'))

test('Bid → contratação direta → ativação → contrato no perfil transportadora, sem XML', async ({ page, browser }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.startsWith('/api/v1/contracts') || path.startsWith(`/api/v1/bids/${bid.id}/`) || path === `/api/v1/demands/${demand.id}`) {
      const response = await route.fetch({ url: `http://127.0.0.1:8767${path}`, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
      return route.fulfill({ response })
    }
    return route.fallback()
  })
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto(`/app/demands/${demand.id}`)
  await page.getByRole('button', { name: 'Contratar diretamente', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Contratar diretamente no Bid' })
  await expect(dialog.getByLabel('Transportadora / filial')).toContainText('Transportadora de teste')
  await expect(dialog.getByLabel('Condições de pagamento')).toHaveValue('30 dias após entrega')
  await dialog.getByLabel('Valor por tonelada (R$/t)').fill('540.25')
  await expect(dialog.getByRole('status')).toContainText('51.864,00')
  await dialog.getByLabel('Justificativa da contratação direta').fill('Condições acordadas para demonstração')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await page.screenshot({ path: `../docs/validation/direct-contracts-20261031/form-${width}.png`, fullPage: false })
  }
  await dialog.getByRole('button', { name: 'Gerar contrato em rascunho' }).click()
  await expect(page).toHaveURL(/\/app\/contracts\/[a-f0-9-]+$/)
  const contractId = page.url().split('/').pop()!
  await expect(page.getByRole('heading', { name: 'Contratação direta', exact: true })).toBeVisible()
  await expect(page.getByText('Condições acordadas para demonstração')).toBeVisible()
  await expect(page.getByText('Rascunho', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Ativar contrato', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByText('Concluído', { exact: true })).toBeVisible()
  await page.reload(); await expect(page.getByText('Concluído', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: '../docs/validation/direct-contracts-20261031/active-contract-1440.png', fullPage: false })
  await page.goto(`/app/demands/${demand.id}`)
  await expect(page.getByRole('heading', { name: 'Contratação direta registrada' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Contratar diretamente', exact: true })).toHaveCount(0)

  const carrier = await browser.newPage()
  await mockAuth(carrier, 'CARRIER'); await mockQuotation(carrier, 'CARRIER', true); await mockMasterData(carrier)
  await carrier.route('**/api/v1/contracts/**', async route => {
    const path = new URL(route.request().url()).pathname
    const response = await route.fetch({ url: `http://127.0.0.1:8767${path}`, headers: { Authorization: `Bearer ${token}`, 'X-Fixture-Role': 'CARRIER' } })
    return route.fulfill({ response })
  })
  await login(carrier, 'CARRIER'); await expect(carrier).toHaveURL(/\/carrier$/)
  await carrier.goto(`/carrier/contracts/${contractId}`)
  await expect(carrier.getByText('Concluído', { exact: true })).toBeVisible()
  await expect(carrier.getByRole('button', { name: 'Ativar contrato' })).toHaveCount(0)
  await carrier.close()
  expect(errors).toEqual([])
})
