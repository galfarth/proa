import type { Page } from '@playwright/test'
import type { MasterDataRecord } from '../src/features/master-data/types'
import { shipperCompany } from './quotation-fixtures'
export const catalogIds = { origin_location_id: '10000000-0000-4000-8000-000000000001', destination_location_id: '10000000-0000-4000-8000-000000000002', product_id: '20000000-0000-4000-8000-000000000001', packaging_id: '30000000-0000-4000-8000-000000000001', unit_id: '40000000-0000-4000-8000-000000000001', vehicle_type_id: '50000000-0000-4000-8000-000000000001' }
export async function mockMasterData(page: Page) {
  const record = (id: string, code: string, name: string): MasterDataRecord => ({ id, code, name, is_active: true, company_id: shipperCompany })
  const catalogs: Record<string, MasterDataRecord[]> = {
    locations: [{ ...record(catalogIds.origin_location_id, 'PORTO', 'São Francisco do Sul/SC'), city: 'São Francisco do Sul', state: 'SC', location_type: 'PORT', country: 'BR' }, { ...record(catalogIds.destination_location_id, 'DESTINO', 'Campo Verde/MT'), city: 'Campo Verde', state: 'MT', location_type: 'WAREHOUSE', country: 'BR' }, record('inexistent', 'OUTRO', 'Inexistente')],
    products: [record(catalogIds.product_id, 'KCL', 'KCL'), ...Array.from({ length: 23 }, (_, i) => record(`product-${i}`, `P${i}`, `Produto ${i}`))],
    packagings: [record(catalogIds.packaging_id, 'BAG', 'Big Bag 1.000 kg')],
    units: [{ ...record(catalogIds.unit_id, 'TON', 'Toneladas'), symbol: 't', measurement_dimension: 'MASS', decimal_precision: 3 }],
    'vehicle-types': [record(catalogIds.vehicle_type_id, 'CARRETA', 'Carreta')],
    routes: [],
  }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    const [resource, id] = url.pathname.replace('/api/v1/', '').split('/')
    if (!catalogs[resource]) return route.fallback()
    const rows = catalogs[resource]
    const method = route.request().method()
    if (method === 'POST') {
      const body = route.request().postDataJSON() as MasterDataRecord
      if (rows.some(r => r.code === body.code && r.company_id === body.company_id)) return route.fulfill({ status: 409, json: { detail: 'Duplicado' } })
      const result = { ...body, id: `created-${resource}-${rows.length}`, is_active: true }
      rows.push(result)
      return route.fulfill({ status: 201, json: result })
    }
    if (id) {
      const row = rows.find(r => r.id === id)
      if (!row) return route.fulfill({ status: 404, json: { detail: 'Ausente' } })
      if (method === 'PATCH') Object.assign(row, route.request().postDataJSON())
      return route.fulfill({ json: row })
    }
    const search = (url.searchParams.get('q') ?? '').toLowerCase()
    const active = url.searchParams.get('active')
    const company = url.searchParams.get('company_id')
    const filtered = rows.filter(r => `${r.code} ${r.name}`.toLowerCase().includes(search) && (active === null || r.is_active === (active === 'true')) && (!company || r.company_id === company || ['units', 'vehicle-types'].includes(resource)))
    const size = Number(url.searchParams.get('page_size') ?? 20), current = Number(url.searchParams.get('page') ?? 1)
    return route.fulfill({ json: { items: filtered.slice((current - 1) * size, current * size), total: filtered.length, page: current, page_size: size } })
  })
  return catalogs
}
export async function selectCatalog(page: Page, label: string, search: string, option: string) {
  const field = page.getByRole('combobox', { name: label, exact: false })
  await field.fill(search)
  await page.getByRole('listbox', { name: label }).getByRole('option', { name: option, exact: false }).click()
  await field.press('Tab')
}
