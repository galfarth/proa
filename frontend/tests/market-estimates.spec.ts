/// <reference types="node" />
import { expect, test } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

test.describe.configure({ mode: 'serial' })
const backend = resolve('../backend')
const installed = ['app/ml/artifacts/market-current.json', 'app/ml/bundled/market/market-current.json'].some(path => existsSync(resolve(backend, path)))
const token = randomUUID()
let server: ChildProcess | undefined
test.beforeAll(async () => {
  if (!installed) return
  server = spawn(resolve(backend, '.venv/bin/python'), ['-m', 'tests.market_demo_server'], { cwd: backend, env: { ...process.env, PROA_MARKET_TEST_TOKEN: token }, stdio: 'pipe' })
  let stderr = ''; server.stderr?.on('data', chunk => { stderr += String(chunk) })
  for (let attempt = 0; attempt < 40; attempt++) {
    if (server.exitCode !== null) throw new Error(`Backend harness failed: ${stderr}`)
    const ready = await fetch('http://127.0.0.1:8766/health').then(response => response.ok).catch(() => false)
    if (ready) return
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  throw new Error(`Backend harness did not start: ${stderr}`)
})
test.afterAll(() => { server?.kill('SIGTERM') })

test('consulta com artefato CONAB real e limpa resultado ao trocar rota', async ({ page }) => {
  test.skip(!installed, 'Adquira e treine o artefato real CONAB antes desta integração.')
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await page.route('**/api/v1/intelligence/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.includes('/market-estimates')) {
      const response = await route.fetch({ url: `http://127.0.0.1:8766${path}`, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
      return route.fulfill({ response })
    }
    if (path.endsWith('/experiments/catalog')) return route.fulfill({ status: 503, json: { detail: 'Historical view outside this integration' } })
    if (path.endsWith('/history') || path.endsWith('/versions')) return route.fulfill({ json: [] })
    return route.fulfill({ json: { status: 'MODEL_NOT_TRAINED', tables: {} } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/predictions')
  const panel = page.getByRole('region', { name: 'Estimar a pesquisa de frete por rota' })
  await expect(panel.getByRole('heading', { name: 'Estimar a pesquisa de frete por rota' })).toBeVisible()
  const origins = panel.getByLabel('Origem da pesquisa')
  await expect(origins.locator('option')).not.toHaveCount(1)
  await origins.selectOption({ index: 1 })
  await panel.getByLabel('Destino da pesquisa').selectOption({ index: 1 })
  await panel.getByRole('button', { name: 'Estimar pesquisa mensal', exact: true }).click()
  await expect(panel.getByTestId('market-estimate-price')).toBeVisible()
  await expect(panel.getByText(/Método: Persistência/)).toBeVisible()
  await panel.getByText('Cobertura, desempenho e limitações da estimativa').click()
  await expect(panel.getByRole('table')).toBeVisible()
  await expect(panel.getByText(/3.035 observações/)).toBeVisible()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map(element => ({ tag: element.tagName, className: element.className })))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}px: ${JSON.stringify(overflow)}`).toBeTruthy()
    await panel.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../docs/validation/market-20261029/market-real-${width}.png`, fullPage: false })
  }
  await origins.selectOption({ index: 2 })
  await expect(panel.getByTestId('market-estimate-price')).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Estimar pesquisa mensal', exact: true })).toBeDisabled()
  expect(errors).toEqual([])
})
