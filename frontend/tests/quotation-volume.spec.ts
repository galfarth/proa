import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { bid, demand, mockQuotation } from './quotation-fixtures'

test('SHIPPER: revisão do Bid localiza o volume decimal da API', async ({ page }) => {
  await mockAuth(page, 'SHIPPER')
  await mockQuotation(page, 'SHIPPER', true)
  await mockMasterData(page)
  let volume = '96.000'
  await page.route(`**/api/v1/demands/${demand.id}`, route => route.fulfill({ json: { ...demand, volume, status: 'QUOTATION', bids: [bid] } }))
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/app$/)

  for (const [raw, display] of [['96.000', '96'], ['1234.567', '1.234,567']]) {
    volume = raw
    await page.goto(`/app/demands/${demand.id}/edit`)
    await expect(page.getByRole('heading', { name: 'Revise antes de publicar' })).toBeVisible()
    await expect(page.locator('.quote-summary')).toContainText(`KCL • ${display} t`)
    await page.screenshot({ path: `../docs/validation/master-data/visual-review/bid-volume-${raw}.png` })
  }
})

test('CARRIER: proposta localiza volume/capacidade e preserva decimal enviado', async ({ page }) => {
  await mockAuth(page, 'CARRIER')
  await mockQuotation(page, 'CARRIER', true)
  await mockMasterData(page)
  let volume = '96.000'
  await page.route(`**/api/v1/opportunities/${bid.id}`, route => route.fulfill({ json: { ...bid, demand: { ...demand, volume }, my_proposals: [] } }))
  await login(page, 'CARRIER')
  await expect(page).toHaveURL(/\/carrier$/)

  for (const [raw, display, capacity, formattedCapacity] of [
    ['96.000', '96', '96.250', '96,25'],
    ['1234.567', '1.234,567', '1234.567', '1.234,567'],
  ]) {
    volume = raw
    await page.goto(`/carrier/opportunities/${bid.id}/proposal`)
    await expect(page.locator('.proposal-summary__volume')).toContainText(`${display} t`)
    await page.getByLabel('Valor total do frete (R$)', { exact: true }).fill('51840')
    await page.getByLabel('Capacidade disponível (t)', { exact: true }).fill(capacity)
    await page.getByLabel('Validade da proposta', { exact: true }).fill('2026-12-21')
    await page.getByLabel('Disponibilidade para carregamento', { exact: true }).fill('2026-12-20')
    await page.getByRole('button', { name: 'Avançar', exact: true }).click()
    await expect(page.locator('.proposal-review')).toContainText(`${formattedCapacity} de ${display} t`)
    await page.screenshot({ path: `../docs/validation/master-data/visual-review/proposal-volume-${raw}.png` })
    await page.getByRole('button', { name: 'Avançar', exact: true }).click()
    const submission = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/opportunities/${bid.id}/proposals`))
    await page.getByRole('button', { name: 'Enviar proposta', exact: true }).click()
    expect((await submission).postDataJSON()).toMatchObject({ available_capacity: capacity })
    await expect(page).toHaveURL(/\/carrier\/proposals$/)
  }
})
