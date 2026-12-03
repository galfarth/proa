import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { bid, carrierCompany, mockQuotation } from './quotation-fixtures'

test('proposta mostra o piso de cada veículo, com a distância do embarcador', async ({ page }) => {
  await mockAuth(page, 'CARRIER')
  await mockQuotation(page, 'CARRIER', true)
  const types = [{ id: 'truck', name: 'Truck 3 eixos', is_active: true }, { id: 'tritrem', name: 'Tritrem 9 eixos', is_active: true }]
  await page.route(`**/api/v1/companies/${carrierCompany}`, route => route.fulfill({ json: { id: carrierCompany, vehicle_types: types } }))
  let distance: string | null = '1800'
  await page.route('**/antt-reference**', route => {
    const type = types.find(item => item.id === new URL(route.request().url()).searchParams.get('vehicle_type_id'))
    const reference = { vehicle_type: type?.name ?? 'Carreta 5 eixos', per_vehicle: '12000.00', payload_t: '32', vehicles: 3, total: type?.id === 'truck' ? '60000.00' : '36000.00', per_ton: '375.00', regulation: '', exclusions: 'Não inclui pedágio.', requires_revalidation: false, validity_note: '' }
    return route.fulfill({ json: { distance_km: distance, cargo_type: 'Carga Geral', cargo_types: ['Carga Geral'], reference: distance ? reference : null } })
  })
  await login(page, 'CARRIER')
  await expect(page).toHaveURL(/\/carrier$/)
  await page.goto(`/carrier/opportunities/${bid.id}/proposal`)
  await page.getByLabel(/Valor/).first().fill('50000')
  await page.getByRole('checkbox', { name: 'Truck 3 eixos' }).check()
  await page.getByRole('checkbox', { name: 'Tritrem 9 eixos' }).check()

  const floor = page.getByRole('complementary', { name: 'Comparação com o piso mínimo ANTT' })
  await expect(floor.getByRole('region', { name: 'Piso com Truck 3 eixos' })).toContainText('10.000,00 abaixo do piso')
  await expect(floor.getByRole('region', { name: 'Piso com Tritrem 9 eixos' })).toContainText('14.000,00 acima do piso')
  await expect(floor).toContainText('1.800 km informados pelo embarcador')
  await expect(floor.getByRole('spinbutton')).toHaveCount(0)

  distance = null
  await page.reload()
  await expect(floor).toContainText('O embarcador não informou a distância')
  await expect(floor.getByRole('spinbutton')).toHaveCount(0)
})
