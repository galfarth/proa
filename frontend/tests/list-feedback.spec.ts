import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'

test.beforeEach(async ({ page }) => {
  await mockAuth(page, 'SHIPPER')
  await mockQuotation(page, 'SHIPPER', true)
  await mockMasterData(page)
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/app$/)
})

test('ordenar mostra o carregamento enquanto a lista não chega', async ({ page }) => {
  await page.goto('/app/demands')
  const header = page.getByRole('columnheader', { name: 'Volume' }).getByRole('button')
  await expect(header).toBeVisible()
  await page.route('**/api/v1/demands?**', async route => {
    await new Promise(resolve => setTimeout(resolve, 1500))
    await route.fallback()
  })
  await header.click()
  await expect(page.getByText('Atualizando a lista…')).toBeVisible()
  await expect(page.getByText('Atualizando a lista…')).toBeHidden()
})

test('nova demanda filtra origem e destino pelo tipo do local', async ({ page }) => {
  await page.goto('/app/demands/new')
  for (const [group, label, kind] of [['Tipo do local de carregamento', 'Armazém', 'WAREHOUSE'], ['Tipo do local de entrega', 'Cliente', 'CUSTOMER']]) {
    const search = page.waitForRequest(request => request.url().includes(`location_kind=${kind}`))
    await page.getByRole('group', { name: group }).getByRole('radio', { name: label }).check()
    await page.getByRole('combobox', { name: group.endsWith('entrega') ? /Destino/ : /Origem/ }).click()
    await search
  }
})
