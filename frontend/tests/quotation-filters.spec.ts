import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'

const lists = [
  { profile: 'SHIPPER', path: '/app/demands', name: 'demands', lastField: 'Responsável' },
  { profile: 'CARRIER', path: '/carrier/opportunities', name: 'opportunities', lastField: 'Máximo' },
  { profile: 'CARRIER', path: '/carrier/proposals', name: 'proposals', lastField: 'Máximo' },
] as const

for (const list of lists) {
  test(`${list.name}: filtros mantêm ações acessíveis com conteúdo rolável`, async ({ page }) => {
    await mockAuth(page, list.profile)
    await mockQuotation(page, list.profile, true)
    await mockMasterData(page)
    await login(page, list.profile)
    await expect(page).toHaveURL(list.profile === 'SHIPPER' ? /\/app$/ : /\/carrier$/)
    await page.goto(list.path)

    for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 900 }, { width: 390, height: 700 }]) {
      await page.setViewportSize(viewport)
      await page.getByRole('button', { name: 'Filtros', exact: true }).click()
      const dialog = page.getByRole('dialog')
      const apply = dialog.getByRole('button', { name: 'Aplicar filtros' })
      const clear = dialog.getByRole('button', { name: 'Limpar', exact: true })
      await expect(apply).toBeInViewport({ ratio: 1 })
      await expect(clear).toBeInViewport({ ratio: 1 })
      await expect(dialog.getByRole('button', { name: 'Fechar filtros' })).toBeInViewport({ ratio: 1 })

      const lastField = dialog.getByRole(list.profile === 'SHIPPER' ? 'combobox' : 'spinbutton', { name: list.lastField, exact: true })
      await lastField.scrollIntoViewIfNeeded()
      await expect(lastField).toBeInViewport({ ratio: 1 })
      await expect(apply).toBeInViewport({ ratio: 1 })
      if (list.profile === 'CARRIER') await lastField.fill('100')

      await page.screenshot({ path: `../docs/validation/master-data/visual-review/${list.name}-filters-${viewport.width}.png` })
      await clear.click()
      if (list.profile === 'CARRIER') await expect(lastField).toHaveValue('')
      await apply.click()
      await expect(dialog).not.toBeVisible()
    }

    await page.getByRole('button', { name: 'Filtros', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const status = list.name === 'demands' ? 'DRAFT' : list.name === 'opportunities' ? 'OPEN' : 'SUBMITTED'
    await dialog.getByRole('combobox', { name: 'Status', exact: true }).selectOption(status)
    const endpoint = `/api/v1/${list.name === 'proposals' ? 'me/proposals' : list.name}`
    const filtered = page.waitForRequest(request => {
      const url = new URL(request.url())
      return url.pathname === endpoint && url.searchParams.get('status') === status
    })
    await dialog.getByRole('button', { name: 'Aplicar filtros' }).click()
    const parameters = new URL((await filtered).url()).searchParams
    expect(parameters.get('company_id')).toBeTruthy()
    expect(parameters.get('branch_id')).toBeTruthy()
    await expect(page.getByRole('button', { name: 'Filtros (1)', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Filtros (1)', exact: true }).click()
    await expect(dialog.getByRole('combobox', { name: 'Status', exact: true })).toHaveValue(status)
    await dialog.getByRole('button', { name: 'Limpar', exact: true }).click()
    const cleared = page.waitForRequest(request => {
      const url = new URL(request.url())
      return url.pathname === endpoint && !url.searchParams.has('status')
    })
    await dialog.getByRole('button', { name: 'Aplicar filtros' }).click()
    await cleared
    await expect(page.getByRole('button', { name: 'Filtros', exact: true })).toBeVisible()
  })
}
