import { ApiError } from '../../services/api'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui/Button'
import { catalogLabels, isGlobalResource, type MasterDataPayload, type MasterDataRecord, type MasterDataResource } from './types'
import { saveCatalog, catalogError } from './api'
import { LocationFields } from './forms/LocationFields'
import { ProductFields } from './forms/ProductFields'
import { RouteFields } from './forms/RouteFields'
import { DescriptionField } from './forms/DescriptionField'
import { InputField } from './forms/fields'
import { useSmartValues } from './useSmartValues'
import { UnitFields } from './forms/UnitFields'
import { PackagingFields } from './forms/PackagingFields'
import './master-data.css'
import { useOrganization } from '../organization/useOrganization'
import { VehicleTypeFields } from './forms/VehicleTypeFields'
import { MaterialField } from '../../components/forms/MaterialField'

type Props = { resource: MasterDataResource; companyId?: string; record?: MasterDataRecord; initialName?: string; onClose: () => void; onSaved: (record: MasterDataRecord) => void }
const fields: Record<MasterDataResource, string[]> = {
  locations: ['location_type', 'tax_id', 'postal_code', 'street', 'number', 'complement', 'district', 'city', 'state', 'country', 'latitude', 'longitude', 'contact_name', 'contact_phone'],
  products: ['description', 'default_unit_id', 'compatible_packaging_ids', 'density_kg_per_l', 'density_source'], packagings: ['description', 'packaging_kind', 'nominal_weight_kg', 'count_unit_symbol', 'measurement_dimension', 'nominal_capacity', 'capacity_unit_symbol'],
  routes: ['origin_location_id', 'destination_location_id', 'distance_km'], units: ['symbol', 'measurement_dimension', 'decimal_precision'], 'vehicle-types': ['description', 'category', 'axle_count'], 'vehicle-implements': [],
}
export function FormDrawer({ resource, companyId, record, initialName = '', onClose, onSaved }: Props) {
  const org = useOrganization()
  const global = isGlobalResource(resource)
  const lockedUnit = resource === 'units' && !!record
  const dialog = useRef<HTMLDialogElement>(null)
  const { values, set, applyAuto, clearAuto, automatic } = useSmartValues(() => {
    const initial: MasterDataPayload = { name: initialName, ...(resource === 'locations' ? { location_type: 'OTHER', country: 'BR' } : {}), ...(resource === 'vehicle-types' ? { category: 'RIGID', axle_count: null } : {}), ...(resource === 'products' ? { density_kg_per_l: null, density_source: '' } : {}), ...(resource === 'packagings' ? { packaging_kind: 'UNKNOWN', nominal_weight_kg: null, count_unit_symbol: null, measurement_dimension: 'MASS', nominal_capacity: null, capacity_unit_symbol: null } : {}), ...(resource === 'units' ? { symbol: '', measurement_dimension: '', decimal_precision: 3 } : {}) }
    if (record) for (const key of ['name', ...fields[resource]]) { const value = record[key as keyof MasterDataRecord]; if (typeof value !== 'object' && value !== undefined) initial[key] = value; else if (value === null) initial[key] = null }
    return initial
  })
  const guard = useUnsavedChangesGuard(values)
  const close = () => { if (!busy) guard.requestLeave(onClose) }
  const [error, setError] = useState('')
  const [fieldErrors,setFieldErrors] = useState<Record<string,string>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => { const node = dialog.current; const previous = document.activeElement as HTMLElement | null; node?.showModal(); return () => { node?.close(); previous?.focus() } }, [])
  const props = { fieldErrors, values, set, applyAuto, clearAuto, automatic, companyId: companyId ?? '' }
  async function save() {
    if (busy) return
    setBusy(true); setError('')
    if (!global && !companyId) { setError('Selecione a empresa do cadastro.'); setBusy(false); return }
    const payload: MasterDataPayload = { ...values, ...(!global && companyId ? { company_id: companyId } : {}) }
    for (const key of ['latitude', 'longitude', 'distance_km', 'nominal_weight_kg', 'count_unit_symbol', 'nominal_capacity', 'capacity_unit_symbol', 'density_kg_per_l', 'default_unit_id', 'default_packaging_id']) if (payload[key] === '') payload[key] = null
    if (resource === 'products') { const informed = payload.density_kg_per_l != null; payload.density_status = informed ? 'CONFIRMED' : 'PENDING'; if (!informed) payload.density_source = '' }
    const changes = record ? Object.fromEntries(Object.entries(payload).filter(([key, value]) => value !== record[key as keyof MasterDataRecord])) : payload
    try { const result = await saveCatalog(resource, changes, record?.id); guard.markSaved(); onSaved(result) } catch (e) { setError(catalogError(e)); setFieldErrors(e instanceof ApiError ? e.fieldErrors : {}) } finally { setBusy(false) }
  }
  return createPortal(<dialog ref={dialog} className={`md-drawer app-shell${global ? ' app-shell--admin' : ''}`} aria-labelledby="md-form-title" onCancel={e => { e.preventDefault(); close() }}><form onSubmit={e => { e.preventDefault(); e.stopPropagation(); void save() }}>
    <header><div><p>CADASTROS</p><h2 id="md-form-title">{record ? 'Editar' : 'Cadastrar'} {catalogLabels[resource].singular}</h2></div><button type="button" onClick={close} disabled={busy} aria-label="Fechar cadastro">×</button></header>
    <p className="md-form-company">{global ? 'Catálogo global • compartilhado entre as empresas' : `Empresa: ${org.companies.find(c => c.id === companyId)?.name ?? companyId}`}</p><div className="md-form-grid"><MaterialField className="md-field" label={<>Código</>}><input readOnly value={record?.code ?? ''} placeholder={record ? '' : 'Gerado ao salvar'} /></MaterialField><InputField {...props} field="name" label="Nome" required />
      {resource === 'units' && <UnitFields {...props} locked={lockedUnit} />}
      {resource === 'locations' && <LocationFields {...props} />}{resource === 'products' && <ProductFields {...props} />}{resource === 'packagings' && <PackagingFields {...props} />}{resource === 'routes' && <RouteFields {...props} />}{resource === 'vehicle-types' && <VehicleTypeFields {...props} />}
      {['products', 'packagings', 'vehicle-types'].includes(resource) && <DescriptionField {...props} />}
    </div>
    {error && <p role="alert" className="md-error">{error}</p>}
    <footer><p>{global ? 'O cadastro ficará disponível para todas as empresas.' : 'O cadastro ficará disponível para reutilização nesta empresa.'}</p><Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar cadastro'}</Button></footer>
  </form></dialog>, document.body)
}
