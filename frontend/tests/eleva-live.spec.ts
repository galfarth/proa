import { expect, test } from '@playwright/test'

test.describe('integração local sem interceptações', () => {
  test('login e proteção de rota funcionam no desktop e mobile', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    await page.goto('/app/master-data/partners')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Acessar o Proa' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Contate-nos' })).toHaveAttribute('href', /mailto:gabrielschroederalfarth%40gmail\.com/)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible()
    await expect(page.getByLabel('Senha', { exact: true })).toBeVisible()
    expect(consoleErrors).toEqual([])
  })

  test('API real exige autenticação nos novos cadastros', async ({ request }) => {
    const response = await request.get(
      'http://127.0.0.1:8001/api/v1/operational/partners?company_id=3435ca1d-2d45-555e-937f-5a797c9d7f37',
    )
    expect(response.status()).toBe(401)
  })
})
