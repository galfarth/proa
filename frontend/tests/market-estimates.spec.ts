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
const python = resolve(backend, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')
const installed = ['app/ml/artifacts/market-current.json', 'app/ml/bundled/market/market-current.json'].some(path => existsSync(resolve(backend, path)))
const token = randomUUID()
let server: ChildProcess | undefined
test.beforeAll(async () => {
  if (!installed) return
  server = spawn(python, ['-m', 'tests.market_demo_server'], { cwd: backend, env: { ...process.env, PROA_MARKET_TEST_TOKEN: token }, stdio: 'pipe' })
  let stderr = ''; server.stderr?.on('data', chunk => { stderr += String(chunk) })
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Backend harness failed: ${stderr}`)
    const ready = await fetch('http://127.0.0.1:8766/health').then(response => response.ok).catch(() => false)
    if (ready) return
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`Backend harness did not start: ${stderr}`)
})
test.afterAll(() => { server?.kill() })

test('análise preditiva lista estimativas reais por rota e explica o modelo', async ({ page }) => {
  test.skip(!installed, 'Adquira e treine o artefato real CONAB antes desta integração.')
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await page.route('**/api/v1/intelligence/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.includes('/market-estimates')) {
      const response = await route.fetch({ url: `http://127.0.0.1:8766${path}`, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
      return route.fulfill({ response })
    }
    if (path.endsWith('/experiments/catalog')) return route.fulfill({ status: 503, json: { detail: 'Historical view outside this integration' } })
    if (path.endsWith('/history')) return route.fulfill({ json: [] })
    return route.fulfill({ json: { status: 'MODEL_NOT_TRAINED' } })
  })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/predictions')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Análise preditiva de fretes')
  const routes = page.getByRole('region', { name: 'Rotas monitoradas' })
  await expect(routes.getByTestId('route-estimate-price').first()).toBeVisible()
  const total = await routes.getByRole('listitem').count()
  expect(total).toBeGreaterThan(1)
  await expect(page.getByText('3.035', { exact: true })).toBeVisible()
  // The history size is not the training size: show how many pairs the model used.
  await expect(page.getByText('observações em 41 competências · 571 usadas no modelo')).toBeVisible()
  await expect(page.getByText('67 previsões em jul–set/2026')).toBeVisible()
  const models = page.getByRole('complementary', { name: 'Desempenho dos modelos' })
  await expect(models.getByText('selecionado')).toBeVisible()
  await expect(models.getByRole('list', { name: 'Erro médio por método' }).getByRole('listitem')).toHaveCount(4)

  // No contradictory "unavailable" blocks on the main view.
  await expect(page.getByText('Indisponível', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Previsão não habilitada')).toHaveCount(0)
  // Per-operation form is hidden while no operational model is promoted.
  await expect(page.getByRole('tab', { name: 'Estimar operação' })).toHaveCount(0)

  await routes.getByPlaceholder('Filtrar por cidade ou UF').fill('campinas')
  await expect(routes.getByRole('listitem')).toHaveCount(1)
  await routes.getByPlaceholder('Filtrar por cidade ou UF').fill('zzzz')
  await expect(routes.getByRole('status')).toContainText('Nenhuma rota')
  await routes.getByPlaceholder('Filtrar por cidade ou UF').fill('')
  await expect(routes.getByRole('listitem')).toHaveCount(total)

  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => window.scrollTo(0, 0))
    const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map(element => ({ tag: element.tagName, className: element.className })))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}px: ${JSON.stringify(overflow)}`).toBeTruthy()
    await page.screenshot({ path: test.info().outputPath(`predictive-${width}.png`), fullPage: true })
  }

  const firstTab = page.getByRole('tab', { name: 'Estimativas por rota' })
  await firstTab.focus(); await firstTab.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Histórico e backtesting' })).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/view=validation/)
  // Real history: opens on a covered route with its frozen out-of-sample test.
  await expect(page.getByRole('heading', { name: 'Análise histórica e backtesting' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Rota' })).not.toHaveValue('')
  await expect(page.locator('.route-history__kpis .predictive-kpi')).toHaveCount(3)
  await expect(page.locator('.route-history__backtest .route-history__table').first().locator('tbody tr')).toHaveCount(3)
  await expect(page.getByText('Os meses de teste (jul–set/2026) ficaram fora do treino.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Rota' }).click()
  await expect(page.getByRole('listbox', { name: 'Rotas' }).getByRole('option')).toHaveCount(11)
  await page.getByRole('combobox', { name: 'Rota' }).press('Escape')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: test.info().outputPath('history-1440.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  expect(errors).toEqual([])
})
