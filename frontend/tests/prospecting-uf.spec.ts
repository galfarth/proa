import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

test('prospecção filtra por UFs e permite limpar a busca', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await page.route('**/api/v1/prospecting?**', route => route.fulfill({ json: { items: [], total: 0 } }))
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/intelligence/prospecting')
  await page.getByLabel('UF de origem').selectOption('SC')
  await page.getByLabel('UF de destino').selectOption('GO')
  const request = page.waitForRequest(req => req.url().includes('/prospecting?') && new URL(req.url()).searchParams.get('origin_state') === 'SC')
  await page.getByRole('button', { name: 'Buscar transportadoras' }).click()
  const url = new URL((await request).url())
  expect(url.searchParams.get('destination_state')).toBe('GO')
  expect(url.searchParams.has('origin')).toBe(false)
  await page.getByRole('button', { name: 'Limpar', exact: true }).click()
  await expect(page.getByLabel('UF de origem')).toHaveValue('')
  await expect(page.getByLabel('UF de destino')).toHaveValue('')
  await page.setViewportSize({ width: 375, height: 800 })
  await expect(page.getByLabel('UF de origem')).toBeVisible()
  await expect(page.getByLabel('UF de destino')).toBeVisible()
})
