import type { Dispatch, SetStateAction } from 'react'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { getCatalogRecord } from '../master-data/api'
import type { MasterDataRecord } from '../master-data/types'
export type CatalogForm = { company_id: string; origin_location_id: string; destination_location_id: string; product_id: string; packaging_id: string; unit_id: string; vehicle_type_id: string; route_id: string; origin: string; destination: string; product: string; packaging: string; unit: string }
export function DemandCatalogFields<T extends CatalogForm>({ form, setForm }: { form: T; setForm: Dispatch<SetStateAction<T>> }) {
  const set = (field: keyof CatalogForm, record: MasterDataRecord | null, label?: keyof CatalogForm) => setForm(f => ({ ...f, [field]: record?.id ?? '', ...(label ? { [label]: record?.name ?? '' } : {}), ...(['origin_location_id', 'destination_location_id'].includes(field) ? { route_id: '' } : {}) }))
  function product(record: MasterDataRecord | null) {
    set('product_id', record, 'product')
    if (!record) return
    if (record.default_unit_id && !form.unit_id) void getCatalogRecord('units', record.default_unit_id, {}).then(unit => { if (unit.is_active) setForm(f => f.product_id === record.id && !f.unit_id ? { ...f, unit_id: unit.id, unit: unit.symbol ?? '' } : f) }).catch(() => undefined)
    if (record.default_packaging_id && !form.packaging_id) void getCatalogRecord('packagings', record.default_packaging_id, { company_id: form.company_id }).then(pack => { if (pack.is_active) setForm(f => f.product_id === record.id && !f.packaging_id ? { ...f, packaging_id: pack.id, packaging: pack.name } : f) }).catch(() => undefined)
  }
  async function route(record: MasterDataRecord | null) {
    if (!record) { set('route_id', null); return }
    const [origin, destination] = await Promise.all([getCatalogRecord('locations', record.origin_location_id!, { company_id: form.company_id }), getCatalogRecord('locations', record.destination_location_id!, { company_id: form.company_id })])
    if (!origin.is_active || !destination.is_active) return
    setForm(f => ({ ...f, route_id: record.id, origin_location_id: origin.id, destination_location_id: destination.id, origin: origin.name, destination: destination.name }))
  }
  return <>
    <SearchableSelect resource="products" label="Produto" value={form.product_id} companyId={form.company_id} required allowCreate onChange={product} />
    <SearchableSelect resource="locations" label="Origem" value={form.origin_location_id} companyId={form.company_id} required allowCreate onChange={r => set('origin_location_id', r, 'origin')} />
    <SearchableSelect resource="locations" label="Destino" value={form.destination_location_id} companyId={form.company_id} required allowCreate onChange={r => set('destination_location_id', r, 'destination')} />
    <SearchableSelect resource="packagings" label="Embalagem / tipo de carga" value={form.packaging_id} companyId={form.company_id} required allowCreate onChange={r => set('packaging_id', r, 'packaging')} />
    <SearchableSelect resource="units" label="Unidade" value={form.unit_id} required onChange={r => setForm(f => ({ ...f, unit_id: r?.id ?? '', unit: r?.symbol ?? '' }))} />
    <SearchableSelect resource="vehicle-types" label="Tipo de veículo (opcional)" value={form.vehicle_type_id} onChange={r => set('vehicle_type_id', r)} />
    <SearchableSelect resource="routes" label="Rota cadastrada (opcional)" value={form.route_id} companyId={form.company_id} allowCreate onChange={r => { void route(r).catch(() => set('route_id', null)) }} />
  </>
}
