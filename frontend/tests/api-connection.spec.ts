import { test, expect, type Route } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'

for (const role of ['SHIPPER', 'CARRIER'] as const) test(`${role}: API funciona sem métodos estáticos recentes de AbortSignal`, async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true })
    Object.defineProperty(AbortSignal, 'timeout', { value: undefined, configurable: true })
  })
  await mockAuth(page, role); await mockQuotation(page, role, true)
  await login(page, role)
  const root = role === 'SHIPPER' ? '/app' : '/carrier'
  await expect(page).toHaveURL(root)
  await page.goto(role === 'SHIPPER' ? '/app/demands' : '/carrier/opportunities')
  await expect(role === 'SHIPPER' ? page.locator('.quote-table tbody tr') : page.locator('.opportunity-card')).toHaveCount(1)
  await expect(page.getByText('Não foi possível conectar à API. Tente novamente.', { exact: true })).toHaveCount(0)
})

test('consulta lenta pode concluir depois dos antigos 10 segundos, sem repetir requisição', async ({ page }) => {
  await page.goto('/login'); await page.clock.install()
  let captured: Route | undefined; let requests = 0
  await page.route('**/api/v1/connection-test', route => { requests++; captured = route })
  const pending = page.evaluate(async () => {
    const path = '/src/services/api.ts'
    const { apiRequest } = await import(path)
    const response = await apiRequest('/connection-test', { accessToken: 'fixture-only' })
    return response.json()
  })
  await expect.poll(() => !!captured).toBe(true)
  await page.clock.fastForward(11000)
  await captured!.fulfill({ json: { connected: true } })
  expect(await pending).toEqual({ connected: true })
  expect(requests).toBe(1)
})

test('tempo excedido é distinguido de falha de rede e não repete gravações', async ({ page }) => {
  await page.goto('/login'); await page.clock.install()
  let captured: Route | undefined; let requests = 0
  await page.route('**/api/v1/connection-test', route => { requests++; captured = route })
  const pending = page.evaluate(async () => {
    const apiPath = '/src/services/api.ts', quotationPath = '/src/features/quotation/api.ts'
    const { apiRequest } = await import(apiPath)
    const { errorMessage } = await import(quotationPath)
    try { await apiRequest('/connection-test', { method: 'POST', accessToken: 'fixture-only' }); return 'unexpected success' }
    catch (error) { return errorMessage(error) }
  })
  await expect.poll(() => !!captured).toBe(true)
  await page.clock.fastForward(30001)
  expect(await pending).toBe('A API demorou para responder. Tente novamente.')
  expect(requests).toBe(1)
  await captured!.abort().catch(() => {})
})

test('trocar contexto cancela a requisição sem aguardar o limite da API', async ({ page }) => {
  await page.goto('/login')
  let captured: Route | undefined
  await page.route('**/api/v1/connection-test', route => { captured = route })
  const pending = page.evaluate(async () => {
    const path = '/src/services/api.ts'
    const { apiRequest } = await import(path)
    const controller = new AbortController()
    const response = apiRequest('/connection-test', { accessToken: 'fixture-only', signal: controller.signal }).then(() => 'unexpected success', (error: unknown) => error instanceof DOMException ? error.name : 'UnknownError')
    setTimeout(() => controller.abort(), 50)
    return response
  })
  expect(await pending).toBe('AbortError')
  await captured?.abort().catch(() => {})
})
