import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

test('Prospecção e Chat: dados, filtros, conversa e contexto', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await page.route('**/api/v1/prospecting?**', route => route.fulfill({ json: { items: [{ carrier_company_id: 'carrier-1', carrier_name: 'Transportadora de teste', routes: ['Porto/SC → Fazenda/MT'], proposal_count: 2, contract_count: 1, historical_capacity: '96', explanation: '1 contrato no histórico da filial.', availability_note: 'Confirmar capacidade.' }], total: 1 } }))
  await page.route('**/api/v1/chat/messages', async route => {
    const payload = route.request().postDataJSON(); expect(payload.company_id).toBeTruthy(); expect(payload.branch_id).toBeTruthy()
    await route.fulfill({ json: { intent: 'INVOICE_STATUS', answer: 'Encontrei 1 fatura no contexto autorizado.', items: [{ invoice_number: 'FAT-2026-000001', status: 'DIVERGENT' }], links: [], examples: [] } })
  })
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/prospecting'); await expect(page.getByText('Transportadora de teste', { exact: true })).toBeVisible()
  await page.getByLabel('UF de origem').selectOption('SC'); await page.getByRole('button', { name: 'Buscar transportadoras' }).click()
  await page.screenshot({ path: '../docs/validation/intelligence/prospecting.png', fullPage: true })
  await page.goto('/app/chat'); await page.getByLabel('Sua mensagem', { exact: true }).fill('Tenho faturas com divergência?')
  await page.getByRole('button', { name: 'Enviar consulta' }).click(); await expect(page.getByRole('log')).toContainText('FAT-2026-000001')
  for (const width of [1600, 1366, 1024, 768]) { await page.setViewportSize({ width, height: 1000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true) }
  await page.screenshot({ path: '../docs/validation/intelligence/chat.png', fullPage: true })
  await page.getByRole('button', { name: 'Limpar conversa' }).click(); await expect(page.getByRole('log')).not.toContainText('FAT-2026-000001')
})

test('Assistente flutuante mantém conversa e exige opção explícita para IA', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true); await mockMasterData(page)
  const payloads: { use_ai: boolean }[] = []
  await page.route('**/api/v1/chat/messages', async route => {
    payloads.push(route.request().postDataJSON())
    await route.fulfill({ json: { intent: 'AI_UNAVAILABLE', answer: 'A IA externa não está configurada.', items: [], links: [], examples: [] } })
  })
  await login(page, 'CARRIER')
  await page.getByRole('button', { name: 'Abrir assistente PROA', exact: true }).click()
  await expect(page.getByLabel('Sua mensagem', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/chat-desktop.png' })
  await page.setViewportSize({ width: 375, height: 800 })
  await expect(page.getByRole('region', { name: 'Conversa com PROA' })).toBeVisible()
  await page.screenshot({ path: 'test-results/chat-mobile.png' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('region', { name: 'Conversa com PROA' }).getByRole('button', { name: 'Minimizar', exact: true }).focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Abrir assistente PROA' })).toBeFocused()
  await page.getByRole('button', { name: 'Abrir assistente PROA' }).click()
  await page.getByLabel('Sua mensagem', { exact: true }).fill('Explique logística reversa')
  await page.getByRole('button', { name: 'Enviar consulta', exact: true }).click()
  await expect(page.getByRole('log')).toContainText('não está configurada')
  expect(payloads[0].use_ai).toBe(false)
  await page.getByRole('button', { name: 'Minimizar assistente PROA', exact: true }).click()
  await page.getByRole('button', { name: 'Abrir assistente PROA', exact: true }).click()
  await expect(page.getByRole('log')).toContainText('logística reversa')
  await page.getByLabel('Sua mensagem', { exact: true }).fill('Explique consolidação de cargas')
  await page.getByRole('checkbox', { name: /Usar Groq/ }).check()
  await page.getByRole('button', { name: 'Enviar consulta', exact: true }).click()
  await expect(page.getByRole('log')).toContainText('consolidação de cargas')
  expect(payloads[1].use_ai).toBe(true)
  await expect(page.getByRole('checkbox', { name: /Usar Groq/ })).not.toBeChecked()
  await page.setViewportSize({ width: 768, height: 1000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
