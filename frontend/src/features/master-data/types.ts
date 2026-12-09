export type MasterDataResource = 'locations' | 'products' | 'packagings' | 'units' | 'vehicle-types' | 'vehicle-implements' | 'routes'
export type LocationType = 'CUSTOMER' | 'WAREHOUSE' | 'FACTORY' | 'PORT' | 'FARM' | 'BRANCH' | 'OTHER'
export type MasterDataRecord = {
  id: string
  code: string
  name: string
  is_active: boolean
  company_id?: string
  description?: string | null
  location_type?: LocationType
  tax_id?: string | null
  postal_code?: string | null
  street?: string | null
  number?: string | null
  complement?: string | null
  district?: string | null
  city?: string
  state?: string
  country?: string
  latitude?: string | number | null
  longitude?: string | number | null
  contact_name?: string | null
  contact_phone?: string | null
  default_unit_id?: string | null
  category?: string | null
  axle_count?: number | null
  typical_payload_t?: string | number | null
  payload_min_t?: string | number | null
  payload_max_t?: string | number | null
  default_packaging_id?: string | null
  compatible_packaging_ids?: string[]
  packaging_kind?: 'UNITIZED' | 'BULK' | 'UNKNOWN'
  nominal_weight_kg?: string | number | null
  count_unit_symbol?: string | null
  nominal_capacity?: string | number | null
  capacity_unit_symbol?: string | null
  density_kg_per_l?: string | number | null
  density_status?: 'PENDING' | 'CONFIRMED'
  density_source?: string
  symbol?: string
  measurement_dimension?: string
  decimal_precision?: number
  origin_location_id?: string
  destination_location_id?: string
  origin_location?: MasterDataRecord
  destination_location?: MasterDataRecord
  distance_km?: string | number | null
  created_at?: string
  updated_at?: string
}
export type MasterDataPageResult = { items: MasterDataRecord[]; total: number; page: number; page_size: number }
export type MasterDataPayload = Record<string, string | number | boolean | null | string[]>

export const catalogLabels: Record<MasterDataResource, { title: string; singular: string; description: string }> = {
  locations: { title: 'Locais', singular: 'local', description: 'Organize os pontos de origem e destino das operações.' },
  products: { title: 'Produtos', singular: 'produto', description: 'Mantenha os produtos e suas preferências de carga.' },
  packagings: { title: 'Embalagens', singular: 'embalagem', description: 'Padronize as embalagens utilizadas nas demandas.' },
  units: { title: 'Unidades', singular: 'unidade', description: 'Consulte as unidades de medida disponíveis no PROA.' },
  'vehicle-implements': { title: 'Implementos', singular: 'implemento', description: 'Catálogo controlado de implementos, separado dos tipos de veículo.' },
  'vehicle-types': { title: 'Tipos de veículo', singular: 'tipo de veículo', description: 'Consulte os tipos de veículo disponíveis no PROA.' },
  routes: { title: 'Rotas', singular: 'rota', description: 'Reutilize trajetos entre locais cadastrados da empresa.' },
}
export const locationTypeLabels: Record<LocationType, string> = { CUSTOMER: 'Cliente', WAREHOUSE: 'Armazém', FACTORY: 'Fábrica', PORT: 'Porto', FARM: 'Fazenda', BRANCH: 'Filial', OTHER: 'Outro' }
export function isGlobalResource(resource: MasterDataResource) { return resource === 'units' || resource === 'vehicle-types' || resource === 'vehicle-implements' }
/** Units read better by name and symbol ("Tonelada (t)"); other catalogs keep their code. */
export function recordLabel(record: MasterDataRecord) {
  const symbol = (record as { symbol?: unknown }).symbol
  return typeof symbol === 'string' && symbol && 'measurement_dimension' in record && 'decimal_precision' in record ? `${record.name} (${symbol})` : `${record.code} • ${record.name}`
}
