import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { bid, demand, mockQuotation, proposal } from './quotation-fixtures'
import type { ComparisonProposal, Selection } from '../src/features/quotation/types'

test('SHIPPER: comparação, filtros, limite, confirmação, reversão e histórico', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  let awarded = false
  const history: Selection[] = []
  const rows: ComparisonProposal[] = Array.from({ length: 5 }, (_, i) => ({ ...proposal, id: `proposal-${i}`, freight_value: i < 2 ? '51840.00' : '51940.00', price_per_ton: i < 2 ? '540.00' : '541.04', validity_date: i === 4 ? '2020-01-01' : proposal.validity_date, carrier_name: `Transportadora ${i + 1}`, status: i === 4 ? 'EXPIRED' : 'SUBMITTED', is_expired: i === 4, is_lowest_price: i < 2, is_price_tied: i < 2, is_highest_capacity: true, expires_first: i === 0, can_select: i !== 4, difference_from_lowest: i < 2 ? '0.00' : '100.00' }))
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const body = route.request().postDataJSON()
    if (path === `/demands/${demand.id}`) return route.fulfill({ json: { ...demand, status: 'DECISION', proposal_count: rows.length, bids: [{ ...bid, status: awarded ? 'AWARDED' : 'UNDER_REVIEW' }] } })
    if (path === `/bids/${bid.id}/comparison`) return route.fulfill({ json: { bid: { ...bid, status: awarded ? 'AWARDED' : 'UNDER_REVIEW' }, lowest_price: '51840.00', proposals: rows } })
    if (path === `/bids/${bid.id}/selection`) return route.fulfill({ json: { active: history.find(h => !h.reversed_at) ?? null, history, can_reverse: awarded } })
    if (path.endsWith('/select')) {
      expect(body.justification).toBe('Disponibilidade confirmada')
      awarded = true; const id = path.split('/')[2]
      for (const row of rows) { if (!row.is_expired) row.status = row.id === id ? 'SELECTED' : 'NOT_SELECTED'; row.can_select = false }
      history.unshift({ id: 'selection-1', bid_id: bid.id, proposal_id: id, selected_by: 'shipper', selected_at: new Date().toISOString(), justification: body.justification, decision_snapshot: { carrier_name: rows.find(p => p.id === id)!.carrier_name, freight_value: '51840.00' }, reversed_at: null, reversal_reason: null })
      return route.fulfill({ status: 201, json: history[0] })
    }
    if (path.endsWith('/selection/reverse')) { expect(body.reason).toBe('Reavaliar janela'); awarded = false; history[0].reversed_at = new Date().toISOString(); history[0].reversal_reason = body.reason; return route.fulfill({ json: history[0] }) }
    return route.fallback()
  })
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/); await page.goto(`/app/demands/${demand.id}/proposals`)
  await expect(page.locator('.quote-proposal-card')).toHaveCount(5)
  await page.getByLabel('Status', { exact: true }).selectOption('EXPIRED')
  await expect(page.locator('.quote-proposal-card')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  for (let i = 1; i <= 4; i++) await page.getByRole('checkbox', { name: `Comparar Transportadora ${i}`, exact: true }).check()
  await expect(page.getByRole('checkbox', { name: 'Comparar Transportadora 5', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Comparar (4/4)' }).click()
  await expect(page.getByRole('region', { name: 'Tabela comparativa' })).toContainText('Empate de valor')
  for (const width of [1600, 1366, 1024, 768]) {
    await page.setViewportSize({ width, height: 1000 }); await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `../docs/validation/proposal-selection/comparison-${width}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.getByRole('region', { name: 'Tabela comparativa' }).getByRole('button', { name: 'Selecionar', exact: true }).first().click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog.getByRole('button', { name: 'Confirmar seleção' })).toBeDisabled()
  await dialog.getByLabel('Justificativa da decisão').fill('Disponibilidade confirmada')
  await page.screenshot({ path: '../docs/validation/proposal-selection/confirmation-1600.png' })
  await dialog.getByRole('button', { name: 'Confirmar seleção' }).click()
  await expect(page.locator('.quote-proposal-card').first()).toContainText('Selecionada')
  await expect(page.locator('.quote-proposal-card').nth(1)).toContainText('Não selecionada')
  await page.goto(`/app/demands/${demand.id}`)
  await expect(page.getByRole('heading', { name: 'Decisão do Bid' })).toBeVisible()
  await page.screenshot({ path: '../docs/validation/proposal-selection/decision-1600.png', fullPage: true })
  await page.getByRole('button', { name: 'Reverter seleção', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Confirmar reversão' })).toBeDisabled()
  await dialog.getByLabel('Motivo da reversão').fill('Reavaliar janela')
  await dialog.getByRole('button', { name: 'Confirmar reversão' }).click()
  await expect(page.getByText('Seleção revertida. O Bid voltou para análise.')).toBeVisible()
  await page.getByText('Histórico de decisões (1)').click()
  await expect(page.getByText(/Revertida em/)).toContainText('Reavaliar janela')
  expect(errors).toEqual([])
})

for (const [status, label] of [['SELECTED', 'Selecionada'], ['NOT_SELECTED', 'Não selecionada'], ['EXPIRED', 'Expirada'], ['WITHDRAWN', 'Retirada']]) {
  test(`CARRIER: resultado ${status} e restrição por perfil`, async ({ page }) => {
    await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true); await mockMasterData(page)
    await page.route('**/api/v1/me/proposals*', route => route.fulfill({ json: { items: [{ ...proposal, status }], counts: { [status]: 1 }, total: 1, page: 1, page_size: 20 } }))
    await login(page, 'CARRIER'); await expect(page).toHaveURL(/\/carrier$/); await page.goto('/carrier/proposals')
    await expect(page.locator('.quote-table')).toContainText(label)
    await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toHaveCount(0)
    await expect(page.getByText('Justificativa da decisão')).toHaveCount(0)
    if (status === 'SELECTED') await page.screenshot({ path: '../docs/validation/proposal-selection/carrier-selected.png', fullPage: true })
    await page.goto(`/app/demands/${demand.id}/proposals`); await expect(page).toHaveURL(/\/carrier$/)
  })
}
