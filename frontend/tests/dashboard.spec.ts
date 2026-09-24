import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'

for (const role of ['SHIPPER', 'CARRIER'] as const) {
  test(`${role}: shell, filtros, ações e responsividade`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await mockAuth(page, role)
    await login(page, role)
    await expect(page.locator('.dashboard')).toBeVisible()
    const sidebar = page.getByRole('navigation', { name: 'Navegação principal' })
    const expected = role === 'SHIPPER'
      ? ['Visão geral', 'Demandas e Bids', 'Contratos', 'CT-es', 'Faturas', 'Auditorias', 'Pendências', 'Transportadoras', 'Inteligência', 'Chatbot PROA']
      : ['Visão geral', 'Oportunidades', 'Minhas propostas', 'Contratos', 'Documentos', 'Pendências', 'Empresa']
    await expect(sidebar.locator('a, button')).toHaveText(expected)
    await expect(page.getByRole('banner')).toContainText(`Teste ${role}`)
    await expect(page.getByText('Porto Sul', { exact: false })).toHaveCount(0)
    if (role === 'CARRIER') {
      await expect(page.getByText('Nova demanda', { exact: true })).toHaveCount(0)
      await expect(page.getByText('Embarcador', { exact: true })).toHaveCount(0)
      await page.getByRole('button', { name: 'Ver oportunidades', exact: true }).click()
      await expect(page.locator('#operations-heading')).toBeFocused()
    }
    await page.getByRole('banner').getByRole('button', { name: `Teste ${role}`, exact: false }).click()
    await expect(page.getByRole('region', { name: 'Usuário autenticado' })).toContainText(`${role.toLowerCase()}@example.test`)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('region', { name: 'Usuário autenticado' })).toHaveCount(0)
    await page.getByLabel('Buscar operações demonstrativas').fill('Campo Verde')
    await expect(page.locator('.dashboard-operation')).toHaveCount(1)
    await page.getByLabel('Buscar operações demonstrativas').fill('sem-resultado')
    await expect(page.getByRole('status')).toContainText('Nenhum resultado')
    await page.getByLabel('Buscar operações demonstrativas').fill('')
    await page.getByLabel('Período dos dados demonstrativos').selectOption('7')
    await expect(page.locator('.dashboard-operation')).toHaveCount(2)
    await page.getByLabel('Período dos dados demonstrativos').selectOption('30')
    await expect(page.locator('.dashboard-operation')).toHaveCount(4)
    await sidebar.getByRole('button', { name: 'Contratos', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('próxima etapa')
    await page.getByRole('button', { name: 'Fechar aviso' }).click()
    for (const width of [1440, 1600, 1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('.dashboard-kpi')).toHaveCount(4)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(await page.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
      await page.screenshot({ path: `../docs/validation/dashboard/${role.toLowerCase()}/implementation-${width}.png`, fullPage: true })
    }
    await page.getByRole('button', { name: 'Abrir menu' }).click()
    await expect(page.getByRole('button', { name: 'Recolher menu' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeFocused()
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.getByRole('button', { name: 'Recolher menu' }).click()
    await expect(page.locator('.app-shell')).toHaveClass(/collapsed/)
    await page.getByRole('button', { name: 'Expandir menu' }).click()
    await expect(page.locator('.app-shell')).not.toHaveClass(/collapsed/)
    expect(errors).toEqual([])
  })
}
