import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'

test('Cabeçalho ordena a lista inteira pela API: crescente, decrescente e ordem padrão', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true)
  const requested: (string | null)[] = []
  page.on('request', request => { const url = new URL(request.url()); if (url.pathname.endsWith('/api/v1/demands') && url.searchParams.get('page_size') === null) requested.push(url.searchParams.get('sort')) })
  await login(page, 'SHIPPER', true); await expect(page).toHaveURL('/app'); await page.goto('/app/demands')
  const header = page.getByRole('columnheader', { name: 'Volume' })
  await expect(header).toHaveAttribute('aria-sort', 'none')
  await header.getByRole('button').click()
  await expect(header).toHaveAttribute('aria-sort', 'ascending')
  await expect.poll(() => requested.at(-1)).toBe('volume')
  await header.getByRole('button').click()
  await expect(header).toHaveAttribute('aria-sort', 'descending')
  await expect.poll(() => requested.at(-1)).toBe('-volume')
  await header.getByRole('button').click()
  await expect(header).toHaveAttribute('aria-sort', 'none')
  await expect(page.getByLabel('Filtros ativos')).toHaveCount(0)
})
