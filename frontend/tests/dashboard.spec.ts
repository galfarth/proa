import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'

for (const role of ['SHIPPER', 'CARRIER'] as const) {
  test(`${role}: shell, filtros, ações e responsividade`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await mockAuth(page, role)
    await mockQuotation(page, role, true)
    await page.route(/\/api\/v1\/(contracts|ctes|invoices|issues)\?/, route => { const url = new URL(route.request().url()); if (role === 'CARRIER' && /\/(contracts|ctes)$/.test(url.pathname)) { expect(url.searchParams.has('company_id')).toBe(false); expect(url.searchParams.has('carrier_company_id')).toBe(true) } return route.fulfill({ json: { items: [], total: 0, page: 1, page_size: 1 } }) })
    await login(page, role)
    await expect(page.locator('.dashboard')).toBeVisible()
    const sidebar = page.getByRole('navigation', { name: 'Navegação principal' })
    if (role === 'SHIPPER') {
      for (const name of ['Visão geral', 'Operação', 'Financeiro', 'Cadastros', 'Inteligência']) await expect(sidebar.getByRole('button', { name, exact: true })).toBeVisible()
      await expect(sidebar.getByRole('link', { name: 'Demandas e Bids', exact: true })).toBeVisible()
      await expect(page.getByRole('banner').getByRole('button', { name: 'Nova demanda' })).toBeVisible()
    } else { for (const name of ['Visão geral', 'Comercial', 'Operação', 'Financeiro']) await expect(sidebar.getByRole('button', { name, exact: true })).toBeVisible() }
    await expect(page.getByRole('banner')).toContainText(`Teste ${role}`)
    await expect(page.getByText('Porto Sul', { exact: false })).toHaveCount(0)
    if (role === 'CARRIER') {
      await expect(page.getByText('Nova demanda', { exact: true })).toHaveCount(0)
      await expect(page.getByText('Embarcador', { exact: true })).toHaveCount(0)
      await page.getByRole('button', { name: 'Ver oportunidades', exact: true }).click()
      await expect(page).toHaveURL(/\/carrier\/opportunities$/)
      await page.goto('/carrier')
      await expect(page.locator('.dashboard')).toBeVisible()
    }
    await page.getByRole('banner').getByRole('button', { name: `Teste ${role}`, exact: false }).click()
    await expect(page.getByRole('region', { name: 'Usuário autenticado' })).toContainText(`${role.toLowerCase()}@example.test`)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('region', { name: 'Usuário autenticado' })).toHaveCount(0)
    await page.getByLabel('Buscar operações').fill('Campo Verde')
    await expect(page.locator('.dashboard-operation')).toHaveCount(1)
    await expect(page.locator('.dashboard-operation')).toContainText('KCL • 96 t')
    await page.getByLabel('Buscar operações').fill('sem-resultado')
    await expect(page.locator('.dashboard-empty')).toContainText('Nenhum resultado')
    await page.getByLabel('Buscar operações').fill('')
    await page.getByLabel('Período das operações').selectOption('7')
    await expect(page.locator('.dashboard-operation')).toHaveCount(1)
    await page.getByLabel('Período das operações').selectOption('30')
    await expect(page.locator('.dashboard-operation')).toHaveCount(1)
    if (!(await sidebar.getByRole('link', { name: 'Contratos', exact: true }).isVisible())) await sidebar.getByRole('button', { name: 'Operação', exact: true }).click()
    await expect(sidebar.getByRole('link', { name: 'Contratos', exact: true })).toHaveAttribute('href', role === 'SHIPPER' ? '/app/contracts' : '/carrier/contracts')
    for (const width of [1440, 1600, 1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('.dashboard-kpi')).toHaveCount(role === 'CARRIER' ? 8 : 11)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(await page.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
      await page.screenshot({ path: `../docs/validation/final-dashboard/${role.toLowerCase()}/implementation-${width}.png`, fullPage: false })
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
    await expect(page.locator('.dashboard-primary')).toBeVisible()
    expect(await page.locator('.dashboard-primary').evaluate(el => el.getBoundingClientRect().width)).toBeLessThan(240)
    const firstMetric = role === 'SHIPPER' ? 'Demandas abertas' : 'Oportunidades abertas'
    await page.getByRole('button', { name: `Ver resumo de ${firstMetric}` }).click()
    const summary = page.getByRole('dialog', { name: firstMetric })
    await expect(summary).toContainText('Escopo consultado')
    await expect(summary).toContainText(role === 'SHIPPER' ? 'Demandas em rascunho ou em cotação' : 'Bids abertos visíveis')
    await summary.getByRole('button', { name: 'Fechar resumo' }).click()
    await page.getByRole('link', { name: new RegExp(`Abrir ${firstMetric}:`) }).click()
    await expect(page).toHaveURL(role === 'SHIPPER' ? /\/app\/demands$/ : /\/carrier\/opportunities$/)
    expect(errors).toEqual([])
  })
}
