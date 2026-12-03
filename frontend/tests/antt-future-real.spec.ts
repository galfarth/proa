import { test, expect } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

const token = randomUUID()
const directory = mkdtempSync(join(tmpdir(), 'proa-antt-test-'))
let server: ChildProcess | undefined
let port = 0
test.beforeAll(async () => {
  const listener = createServer()
  await new Promise<void>(resolve => listener.listen(0, '127.0.0.1', resolve))
  const address = listener.address()
  if (!address || typeof address === 'string') throw new Error('No local test port')
  port = address.port
  await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
  const backend = resolve('../backend')
  server = spawn(resolve(backend, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'), ['-m', 'tests.antt_demo_server'], { cwd: backend, env: { ...process.env, PROA_ANTT_TEST_TOKEN: token, PROA_ANTT_TEST_PORT: String(port), PROA_ANTT_TEST_DB: join(directory, 'test.sqlite') }, stdio: 'pipe' })
  let stderr = ''; server.stderr?.on('data', chunk => { stderr += String(chunk) })
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`ANTT harness failed: ${stderr}`)
    const ready = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Authorization: `Bearer ${token}` } }).then(response => response.ok).catch(() => false)
    if (ready) return
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`ANTT harness did not start: ${stderr}`)
})
test.afterAll(async () => {
  if (server && server.exitCode === null) {
    const closed = new Promise(resolve => server!.once('close', resolve))
    server.kill('SIGTERM')
    const force = setTimeout(() => server?.kill('SIGKILL'), 1500)
    await closed
    clearTimeout(force)
  }
  rmSync(directory, { recursive: true, force: true })
})

test('cotação futura usa API, coeficientes ANTT reais e histórico persistido localmente', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/v1/intelligence/antt/**', async route => {
    const url = new URL(route.request().url())
    const response = await route.fetch({ url: `http://127.0.0.1:${port}${url.pathname}${url.search}`, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
    expect(response.status(), await response.text()).toBe(200)
    return route.fulfill({ response })
  })
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/antt')
  await page.getByLabel('UF de origem').selectOption('SC')
  await page.getByLabel('UF de destino').selectOption('GO')
  await page.getByLabel('Data da operação').fill('2027-01-15')
  await expect(page.getByRole('status').filter({ hasText: 'não comprova o piso vigente' })).toBeVisible()
  await page.getByLabel('Tipo de carga ANTT').selectOption('Granel sólido')
  await page.getByLabel('Número de eixos').selectOption('6')
  await page.getByLabel('Distância rodoviária (km)').fill('1000')
  await page.getByRole('group', { name: /É composição veicular/ }).getByRole('radio', { name: 'Sim' }).check()
  await page.getByRole('group', { name: /alto desempenho/ }).getByRole('radio', { name: 'Não' }).check()
  await page.getByRole('group', { name: /Retorno vazio/ }).getByRole('radio', { name: 'Não' }).check()
  await page.getByLabel('Pedágio da operação (R$)').fill('0')
  await page.getByLabel(/Confirmo que é transporte remunerado/).check()
  await page.getByLabel(/Confirmo a distância rodoviária/).check()
  const calculated = page.waitForResponse(response => response.url().endsWith('/antt/calculate'))
  await page.getByRole('button', { name: 'Calcular', exact: true }).click()
  const response = await calculated
  expect(response.ok()).toBeTruthy()
  const result = await response.json()
  expect(result.floor_total).toBe('8244.11')
  expect(result.requires_revalidation).toBe(true)
  expect(result.parameters.operation_date).toBe('2027-01-15')
  const heading = page.getByRole('heading', { name: 'Piso simulado para cotação' })
  await expect(heading).toBeVisible()
  await expect(page.getByText('R$ 8.244,11', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Piso base por distância', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Comparação por categoria ANTT', exact: true })).toBeVisible()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await heading.evaluate(element => element.scrollIntoView({ block: 'start' }))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await page.screenshot({ path: `../docs/validation/antt-future-quotes-20261029/real-${width}.png`, fullPage: false })
  }
  writeFileSync('../docs/validation/antt-future-quotes-20261029/real-calculation.json', JSON.stringify({ identity_and_company: 'isolated fixtures', database: 'local SQLite', coefficients: 'real official persisted manifest', result }, null, 2))
  await page.reload()
  await page.getByText('Simulações salvas nesta filial', { exact: true }).click()
  await page.getByRole('button', { name: '2027-01-15 • SC → GO' }).click()
  await expect(heading).toBeVisible()
  await expect(page.getByText('R$ 8.244,11', { exact: true }).first()).toBeVisible()
  const changed = page.waitForResponse(response => response.url().includes('operation_date=2027-02-15'))
  await page.getByLabel('Data da operação').fill('2027-02-15')
  await changed
  await expect(page.getByText('R$ 8.244,11', { exact: true })).toHaveCount(0)
  expect(errors).toEqual([])
  await page.unrouteAll({ behavior: 'wait' })
})

test('ICMS interno AM é automático e chega à composição comercial real', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/v1/intelligence/antt/**', async route => {
    const url = new URL(route.request().url())
    const response = await route.fetch({ url: `http://127.0.0.1:${port}${url.pathname}${url.search}`, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
    expect(response.status(), await response.text()).toBe(200)
    // The page aborts superseded calculations; fulfilling an aborted request is a no-op.
    return route.fulfill({ response }).catch(error => { if (!String(error).includes('already handled')) throw error })
  })
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/antt')
  await page.getByLabel('UF de origem').selectOption('AM')
  await page.getByLabel('UF de destino').selectOption('AM')
  await page.getByLabel('Data da operação').fill('2026-10-31')
  await expect(page.getByText(/ICMS interno de referência: 20%/)).toBeVisible()
  await page.getByLabel('Tipo de carga ANTT').selectOption('Granel sólido')
  await page.getByLabel('Número de eixos').selectOption('6')
  await page.getByLabel('Distância rodoviária (km)').fill('1000')
  await page.getByRole('group', { name: /É composição veicular/ }).getByRole('radio', { name: 'Sim' }).check()
  await page.getByRole('group', { name: /alto desempenho/ }).getByRole('radio', { name: 'Não' }).check()
  await page.getByRole('group', { name: /Retorno vazio/ }).getByRole('radio', { name: 'Não' }).check()
  await page.getByLabel('Pedágio da operação (R$)').fill('0')
  await page.getByLabel(/Confirmo que é transporte remunerado/).check()
  await page.getByLabel(/Confirmo a distância rodoviária/).check()
  await page.getByRole('button', { name: 'Calcular', exact: true }).click()
  const icms = page.getByLabel('ICMS do frete (%)')
  await expect(icms).toHaveValue('20')
  await page.getByLabel('Raio adicional (km)').fill('0')
  await page.getByLabel('Peso (t)').fill('48')
  await page.getByLabel('Margem da transportadora (%)').fill('5')
  await icms.fill('12')
  await expect(page.getByText(/ICMS ajustado manualmente/)).toBeVisible()
  await page.getByRole('button', { name: 'Usar ICMS de referência (20%)' }).click()
  await expect(icms).toHaveValue('20')
  const commercial = page.waitForResponse(response => response.url().endsWith('/antt/commercial'))
  await page.getByRole('button', { name: 'Calcular composição comercial' }).click()
  const response = await commercial
  expect(response.request().postDataJSON().icms_percent).toBe('20')
  expect(Number((await response.json()).carrier)).toBe(10992.15)
  await expect(page.getByText('R$ 10.992,15', { exact: true })).toBeVisible()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.getByRole('heading', { name: 'Composição comercial da planilha' }).evaluate(element => element.scrollIntoView({ block: 'start' }))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await page.screenshot({ path: `../docs/validation/icms-autofill-20261031/AM-${width}.png`, fullPage: false })
  }
  await icms.fill('12')
  await expect(page.getByText('R$ 10.992,15', { exact: true })).toHaveCount(0)
  await page.getByLabel('UF de destino').selectOption('GO')
  await expect(icms).toHaveCount(0)
  await page.getByRole('button', { name: 'Calcular', exact: true }).click()
  await expect(icms).toHaveValue('12')
  expect(errors).toEqual([])
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})
