import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData, selectCatalog } from './master-data-fixtures'
test('Inteligência: navegação e indisponibilidade explícita sem resultados fictícios', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  for (const mode of ['predictions', 'antt']) {
    await page.goto(`/app/intelligence/${mode}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(mode === 'antt' ? 'Simulador de Piso Mínimo ANTT' : 'Análise preditiva de fretes')
    await expect(page.getByText(mode === 'antt' ? 'Cálculo indisponível' : 'Previsão indisponível', { exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Origem', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Revisar parâmetros' })).toBeEnabled()
    await selectCatalog(page, 'Origem', 'PORTO', 'PORTO')
    await selectCatalog(page, 'Destino', 'DESTINO', 'DESTINO')
    await selectCatalog(page, 'Produto', 'KCL', 'KCL')
    await selectCatalog(page, 'Tipo de veículo', 'Carreta', 'CARRETA')
    await page.getByLabel('Volume (t)', { exact: true }).fill('40')
    await page.getByLabel('Data prevista', { exact: true }).fill('2026-10-09')
    if (mode === 'antt') {
      await page.getByLabel('Distância (km)', { exact: true }).fill('840')
      await page.getByLabel('Número de eixos', { exact: true }).fill('7')
    }
    await page.getByRole('button', { name: 'Revisar parâmetros' }).click()
    await expect(page.getByRole('heading', { name: 'Parâmetros informados' })).toBeVisible()
    await expect(page.locator('aside').getByText('40 t', { exact: true })).toBeVisible()
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      await page.screenshot({ path: `../docs/validation/sprint/intelligence-${mode}-${width}.png`, fullPage: true })
    }
  }
  expect(errors).toEqual([])
})
