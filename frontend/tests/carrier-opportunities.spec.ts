import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { bid, mockQuotation } from './quotation-fixtures'

test('Oportunidades: prazo em destaque e próximo passo da transportadora', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true)
  await login(page, 'CARRIER')
  await page.goto('/carrier/opportunities')
  const row = page.getByRole('listitem').filter({ hasText: bid.code })
  await expect(row.getByText(/^Encerra (hoje|amanhã|em \d+ dias)$|^Prazo encerrado$/)).toBeVisible()
  const send = row.getByRole('link', { name: 'Enviar proposta' })
  await expect(send).toHaveAttribute('href', `/carrier/opportunities/${bid.id}/proposal`)
  await send.click()
  await expect(page).toHaveURL(new RegExp(`/carrier/opportunities/${bid.id}/proposal$`))
})
