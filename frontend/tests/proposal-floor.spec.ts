import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { bid, carrierCompany, demand, mockQuotation } from './quotation-fixtures'

test('proposta mostra o piso de cada veículo, com a distância do embarcador', async ({ page }) => {
  await mockAuth(page, 'CARRIER')
  await mockQuotation(page, 'CARRIER', true)
  const types = [{ id: 'truck', name: 'Truck 3 eixos', is_active: true }, { id: 'tritrem', name: 'Tritrem 9 eixos', is_active: true }, { id: 'tractor', name: 'Cavalo mecânico 6x2', is_active: true }]
  await page.route(`**/api/v1/companies/${carrierCompany}`, route => route.fulfill({ json: { id: carrierCompany, vehicle_types: types } }))
  let distance: string | null = '1800'
  await page.route('**/antt-reference**', route => {
    const type = types.find(item => item.id === new URL(route.request().url()).searchParams.get('vehicle_type_id'))
    if (type?.id === 'tractor') return route.fulfill({ status: 422, json: { detail: 'O cavalo mecânico sozinho não tem piso: selecione o conjunto com a carreta.' } })
    const reference = { vehicle_type: type?.name ?? 'Carreta 5 eixos', per_vehicle: '12000.00', payload_t: '32', vehicles: 3, total: type?.id === 'truck' ? '60000.00' : '36000.00', per_ton: type?.id === 'truck' ? '625.00' : '375.00', regulation: '', exclusions: 'Não inclui pedágio.', requires_revalidation: false, validity_note: '' }
    return route.fulfill({ json: { distance_km: distance, cargo_type: 'Carga Geral', cargo_types: ['Carga Geral'], reference: distance || new URL(route.request().url()).searchParams.get('distance_km') ? reference : null } })
  })
  const place = { id: 'x', code: 'LOC-1', name: '', is_active: true }
  await page.route(`**/api/v1/opportunities/${bid.id}`, route => route.fulfill({ json: { ...bid, my_proposals: [], demand: { ...demand, origin: 'ANDALI', destination: 'AGRICOLA ANDREIS - CORBELIA/PR', distance_km: '1800.000', catalog_references: { origin_location_id: { ...place, city: 'RIO VERDE/GO', address: 'Rua A, 950 • Sol • CEP 89086010' }, destination_location_id: { ...place, city: 'CORBÉLIA/PR', address: '' } } } } }))
  await login(page, 'CARRIER')
  await expect(page).toHaveURL(/\/carrier$/)
  await page.goto(`/carrier/opportunities/${bid.id}/proposal`)
  const summary = page.getByRole('region', { name: 'Resumo da oportunidade' })
  await expect(summary.getByText('Local de coleta').locator('..')).toContainText('RIO VERDE/GO')
  await expect(summary.getByText('Local de entrega final').locator('..')).toContainText('CORBÉLIA/PR')
  await page.getByLabel(/Valor/).first().fill('50000')
  await page.getByRole('checkbox', { name: 'Truck 3 eixos' }).check()
  await page.getByRole('checkbox', { name: 'Tritrem 9 eixos' }).check()

  const floor = page.getByRole('complementary', { name: 'Comparação com o piso mínimo ANTT' })
  await expect(floor.getByRole('region', { name: 'Piso com Truck 3 eixos' })).toContainText('104,17/t abaixo do piso')
  await expect(floor.getByRole('region', { name: 'Piso com Tritrem 9 eixos' })).toContainText('145,83/t acima do piso')
  await expect(floor.getByText('3 viagens, total de')).toHaveCount(2)
  await expect(floor.getByText('3 viagens, total de').first()).toBeHidden()
  await expect(floor).toContainText('1.800 km informados pelo embarcador')
  await expect(floor.getByRole('spinbutton')).toHaveCount(0)

  distance = null
  await page.reload()
  await page.getByLabel(/Valor/).first().fill('50000')
  for (const type of types) await page.getByRole('checkbox', { name: type.name }).setChecked(true)
  await expect(floor).toContainText('Informe a distância para ver o piso de cada veículo')
  await floor.getByLabel('Distância da rota (km)').pressSequentially('850', { delay: 350 })
  await expect(floor.getByLabel('Distância da rota (km)')).toHaveValue('850')
  await expect(floor.getByRole('region', { name: 'Piso com Truck 3 eixos' })).toContainText('104,17/t abaixo do piso')
  await expect(floor.getByRole('region', { name: 'Piso com Tritrem 9 eixos' })).toContainText('145,83/t acima do piso')
  await expect(floor).not.toContainText('informados pelo embarcador')
  await expect(floor).toContainText('Cavalo mecânico 6x2: O cavalo mecânico sozinho não tem piso')
  if (process.env.SHOT) await floor.screenshot({ path: process.env.SHOT })
})
