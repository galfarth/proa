import { test, expect } from '@playwright/test'
import { mockAuth, login } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'

test.use({ hasTouch: true })

for (const profile of ['SHIPPER', 'CARRIER'] as const) {
  test(`Gráficos ${profile}: valores sem hover, séries, zero, ausente, teclado e toque`, async ({
    page,
  }) => {
    await mockAuth(page, profile)
    await mockQuotation(page, profile)
    await page.route('**/api/v1/dashboard/analytics?*', (route) =>
      route.fulfill({
        json: {
          current: {},
          previous: {},
          monthly: [
            { month: '2026-08', contracted: '1000.50', invoiced: '750.25' },
            { month: '2026-09', contracted: '0', invoiced: '0' },
            { month: '2026-10', contracted: null, invoiced: '500' },
          ],
          contract_status: { ACTIVE: 2 },
          invoice_status: { DRAFT: 0 },
          issue_severity: {},
          financial_difference: '0',
          average_resolution_hours: null,
          carriers: [],
          invoice_details: [],
          limitations: [],
        },
      }),
    )
    await login(page, profile)
    await expect(page).toHaveURL(profile === 'SHIPPER' ? '/app' : '/carrier')
    await page
      .getByRole('button', { name: 'Abrir análise por período' })
      .click()
    const chart = page.getByRole('region', {
      name: 'Evolução mensal dos valores',
      exact: true,
    })
    await expect(
      chart.getByRole('row').filter({ hasText: '2026-08' }),
    ).toContainText('R$ 1.000,50')
    await expect(
      chart.getByRole('row').filter({ hasText: '2026-08' }),
    ).toContainText('R$ 750,25')
    await expect(
      chart.getByRole('row').filter({ hasText: '2026-09' }),
    ).toContainText('R$ 0,00')
    await expect(
      chart.getByRole('row').filter({ hasText: '2026-10' }),
    ).toContainText('Indisponível')
    const first = chart.getByRole('button').first()
    await first.hover()
    await expect(chart.getByRole('tooltip')).toContainText(
      'Faturado: R$ 750,25',
    )
    await first.focus()
    await expect(chart.getByRole('tooltip')).toContainText(
      'Contratado: R$ 1.000,50',
    )
    await first.press('Escape')
    await expect(chart.getByRole('tooltip')).toHaveCount(0)
    await page.setViewportSize({ width: 390, height: 844 })
    await first.tap()
    await expect(chart.getByRole('tooltip')).toBeVisible()
    await expect(chart.getByRole('table')).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    const distribution = page.getByRole('button', {
      name: /Ativo: 2 registros/,
    })
    await distribution.tap()
    await expect(
      page.getByRole('tooltip').filter({ hasText: '2 registros' }),
    ).toBeVisible()
    await page.screenshot({
      path: `../docs/final-acceptance/charts/${profile.toLowerCase()}-390.png`,
      fullPage: true,
    })
  })
}

for (const monthly of [
  [],
  [{ month: '2026-10', contracted: '0', invoiced: '0' }],
]) {
  test(`Evolução mensal: ${monthly.length ? 'um ponto com zero' : 'estado vazio'}`, async ({
    page,
  }) => {
    await mockAuth(page, 'CARRIER')
    await mockQuotation(page, 'CARRIER')
    await page.route('**/api/v1/dashboard/analytics?*', (route) =>
      route.fulfill({
        json: {
          current: {},
          previous: {},
          monthly,
          contract_status: {},
          invoice_status: {},
          issue_severity: {},
          financial_difference: '0',
          average_resolution_hours: null,
          carriers: [],
          invoice_details: [],
          limitations: [],
        },
      }),
    )
    await login(page, 'CARRIER')
    await expect(page).toHaveURL('/carrier')
    await page
      .getByRole('button', { name: 'Abrir análise por período' })
      .click()
    if (!monthly.length)
      await expect(
        page.getByText('Sem valores contratados ou faturados no período.'),
      ).toBeVisible()
    else {
      const chart = page.getByRole('region', {
        name: 'Evolução mensal dos valores',
        exact: true,
      })
      await expect(
        chart.getByRole('row').filter({ hasText: '2026-10' }),
      ).toContainText('R$ 0,00')
      await chart.getByRole('button').focus()
      await expect(chart.getByRole('tooltip')).toContainText(
        'Contratado: R$ 0,00',
      )
    }
  })
}
