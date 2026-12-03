import { Loading } from '../../components/feedback/Loading'
import { useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { getCatalogRecord, getCompatiblePackagings } from '../master-data/api'
import type { MasterDataRecord } from '../master-data/types'
import { quantity } from './format'
export type CatalogForm = { company_id: string; origin_location_id: string; destination_location_id: string; product_id: string; packaging_id: string; unit_id: string; vehicle_type_id: string; route_id: string; distance_km: string; origin: string; destination: string; product: string; packaging: string; unit: string }
const placeKinds = [['', 'Todos'], ['WAREHOUSE', 'Armazém'], ['CUSTOMER', 'Cliente'], ['SUPPLIER', 'Fornecedor'], ['OTHER', 'Outros']] as const

/** Origin or destination: the kind of place narrows the list of locations. */
function PlaceField({ kindLabel, ...field }: { kindLabel: string; label: string; value: string; companyId: string; error?: string; onChange: (record: MasterDataRecord | null) => void }) {
  const [kind, setKind] = useState('')
  const name = useId()
  return <div className="place-field">
    <fieldset><legend>{kindLabel}</legend>{placeKinds.map(([id, label]) => <label key={id}><input type="radio" name={name} checked={kind === id} onChange={() => setKind(id)} /><span>{label}</span></label>)}</fieldset>
    <SearchableSelect key={kind} resource="locations" required allowCreate filters={kind ? { location_kind: kind } : undefined} emptyMessage={kind === 'SUPPLIER' ? 'Nenhum fornecedor com endereço cadastrado. Inclua o endereço em Clientes e fornecedores.' : undefined} {...field} />
  </div>
}

/** Catalog-backed demand fields. `section` renders only the route or only the cargo part. */
export function DemandCatalogFields<T extends CatalogForm>({ form, setForm, errors = {}, section = 'all', children }: { children?: ReactNode; form: T; setForm: Dispatch<SetStateAction<T>>; errors?: Partial<Record<keyof T, string>>; section?: 'all' | 'route' | 'cargo' }) {
  const showRoute = section !== 'cargo', showCargo = section !== 'route'
  const productRequest = useRef<AbortController | null>(null)
  const routeRequest = useRef<AbortController | null>(null)
  const manual = useRef({ unit: !!form.unit_id, packaging: !!form.packaging_id })
  const [productNotice, setProductNotice] = useState('')
  const [routeNotice, setRouteNotice] = useState('')
  const [routeBusy, setRouteBusy] = useState(false)
  const routeInfo = useQuery({ queryKey: ['demand-route', form.company_id, form.route_id], enabled: showRoute && !!form.route_id,
    queryFn: ({ signal }) => getCatalogRecord('routes', form.route_id, { company_id: form.company_id }, signal) })
  const compatiblePackagings = useQuery({ queryKey: ['compatible-packagings', form.company_id, form.product_id], enabled: showCargo && !!form.company_id && !!form.product_id,
    queryFn: ({ signal }) => getCompatiblePackagings(form.product_id, form.company_id, signal) })
  useEffect(() => () => { productRequest.current?.abort(); routeRequest.current?.abort() }, [])
  useEffect(() => {
    const choices = compatiblePackagings.data
    if (!showCargo || !form.product_id || form.packaging_id || manual.current.packaging || choices?.length !== 1) return
    const only = choices[0]
    setForm(current => current.product_id === form.product_id && current.company_id === form.company_id && !current.packaging_id ? { ...current, packaging_id: only.id, packaging: only.name } : current)
  }, [showCargo, compatiblePackagings.data, form.product_id, form.company_id, form.packaging_id, setForm])
  const set = (field: keyof CatalogForm, record: MasterDataRecord | null, label?: keyof CatalogForm) => setForm(f => ({ ...f, [field]: record?.id ?? '', ...(label ? { [label]: record?.name ?? '' } : {}) }))
  function endpoint(field: 'origin_location_id' | 'destination_location_id', label: 'origin' | 'destination', record: MasterDataRecord | null) {
    routeRequest.current?.abort(); setRouteBusy(false)
    const changed = form[field] !== (record?.id ?? '')
    if (changed && form.route_id) setRouteNotice('Rota removida: origem ou destino foi alterado. Selecione uma rota compatível, se necessário.')
    setForm(f => ({ ...f, [field]: record?.id ?? '', [label]: record?.name ?? '', ...(changed ? { route_id: '', distance_km: '' } : {}) }))
  }
  async function product(record: MasterDataRecord | null) {
    productRequest.current?.abort()
    const controller = new AbortController(); productRequest.current = controller
    const changed = form.product_id !== (record?.id ?? '')
    setForm(f => ({ ...f, product_id: record?.id ?? '', product: record?.name ?? '', ...(changed ? { packaging_id: '', packaging: '' } : {}) })); if (changed) manual.current.packaging = false; setProductNotice('')
    if (!record) return
    const choices = [
      { key: 'unit' as const, id: record.default_unit_id, resource: 'units' as const },
      { key: 'packaging' as const, id: record.default_packaging_id, resource: 'packagings' as const },
    ]
    await Promise.all(choices.map(async ({ key, id, resource }) => {
      if (!id || manual.current[key]) return
      try {
        const selected = await getCatalogRecord(resource, id, resource === 'units' ? {} : { company_id: form.company_id }, controller.signal)
        if (controller.signal.aborted || manual.current[key]) return
        if (key === 'packaging') {
          const compatible = await getCompatiblePackagings(record.id, form.company_id, controller.signal)
          if (controller.signal.aborted || manual.current.packaging) return
          if (!compatible.some(item => item.id === selected.id)) {
            setProductNotice('Um padrão do produto está inativo ou não é compatível. Selecione uma embalagem disponível.'); return
          }
        }
        if (!selected.is_active || (key === 'unit' && !['t', 'kg', 'l', 'un', 'sc'].includes(selected.symbol?.trim().toLowerCase() ?? ''))) {
          setProductNotice('Um padrão do produto está inativo ou não é suportado na cotação. Selecione o cadastro manualmente.'); return
        }
        setForm(f => f.product_id === record.id && f.company_id === form.company_id ? { ...f, [`${key}_id`]: selected.id, [key]: key === 'unit' ? selected.symbol ?? '' : selected.name } : f)
        setProductNotice('Padrões do produto sugeridos nos campos disponíveis. Unidade e embalagem continuam editáveis.')
      } catch { if (!controller.signal.aborted) setProductNotice('Não foi possível consultar os padrões do produto. Selecione unidade e embalagem manualmente.') }
    }))
  }
  async function route(record: MasterDataRecord | null) {
    routeRequest.current?.abort()
    const controller = new AbortController(); routeRequest.current = controller
    set('route_id', null); setRouteNotice(''); setRouteBusy(!!record)
    if (!record) return
    try {
      const [origin, destination] = await Promise.all([
        getCatalogRecord('locations', record.origin_location_id!, { company_id: form.company_id }, controller.signal),
        getCatalogRecord('locations', record.destination_location_id!, { company_id: form.company_id }, controller.signal),
      ])
      if (controller.signal.aborted) return
      if (!origin.is_active || !destination.is_active) { setRouteNotice('A rota contém um local inativo. Selecione locais ativos.'); return }
      setForm(f => f.company_id === form.company_id ? { ...f, route_id: record.id, origin_location_id: origin.id, destination_location_id: destination.id, origin: origin.name, destination: destination.name, ...(record.distance_km ? { distance_km: String(Number(record.distance_km)) } : {}) } : f)
      setRouteNotice('Origem e destino preenchidos pela rota selecionada. Você pode alterá-los.')
    } catch { if (!controller.signal.aborted) setRouteNotice('Não foi possível consultar a rota. Seus locais foram preservados; selecione-os manualmente.') }
    finally { if (!controller.signal.aborted) setRouteBusy(false) }
  }
  return <>
    {showRoute && <>
    <PlaceField kindLabel="Tipo do local de carregamento" label="Origem" value={form.origin_location_id} companyId={form.company_id} error={form.origin_location_id ? undefined : errors.origin_location_id} onChange={r => endpoint('origin_location_id', 'origin', r)} />
    <PlaceField kindLabel="Tipo do local de entrega" label="Destino" value={form.destination_location_id} companyId={form.company_id} error={form.destination_location_id ? undefined : errors.destination_location_id} onChange={r => endpoint('destination_location_id', 'destination', r)} />
    <SearchableSelect resource="routes" label="Rota cadastrada (opcional)" value={form.route_id} companyId={form.company_id} allowCreate onChange={r => { void route(r) }} />
    {children}
    </>}
    {showCargo && <>
    <SearchableSelect resource="products" label="Produto" value={form.product_id} companyId={form.company_id} required allowCreate error={form.product_id ? undefined : errors.product_id} onChange={r => { void product(r) }} />
    <label className="md-field"><span>Embalagem compatível *</span><select aria-label="Embalagem compatível" aria-invalid={!!errors.packaging_id && !form.packaging_id} value={form.packaging_id} required disabled={!form.product_id || compatiblePackagings.isPending} onChange={event => { const row = compatiblePackagings.data?.find(item => item.id === event.target.value) ?? null; manual.current.packaging = true; set('packaging_id', row, 'packaging') }}><option value="">{!form.product_id ? 'Selecione primeiro o produto' : compatiblePackagings.isPending ? 'Carregando compatibilidades…' : 'Selecione'}</option>{compatiblePackagings.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{errors.packaging_id && !form.packaging_id && <small className="quote-field-error" role="alert">{errors.packaging_id}</small>}{form.product_id && !compatiblePackagings.isPending && !compatiblePackagings.data?.length && <small role="status">Este produto ainda não possui embalagem compatível configurada.</small>}</label>
    <SearchableSelect resource="units" label="Unidade" value={form.unit_id} required error={form.unit_id ? undefined : errors.unit_id} onChange={r => { manual.current.unit = true; setForm(f => ({ ...f, unit_id: r?.id ?? '', unit: r?.symbol ?? '' })) }} />
    </>}
    {((showCargo && productNotice) || (showRoute && (routeNotice || routeBusy || routeInfo.data?.distance_km))) && <div className="md-autofill md-caption" role="status">
      {showCargo && productNotice && <p>{productNotice}</p>}{!showRoute ? null : routeBusy ? <Loading compact title="Consultando os locais da rota…" message="" /> : routeNotice && <p>{routeNotice}</p>}
      {showRoute && routeInfo.data?.distance_km && <p>Distância cadastrada da rota: {quantity(routeInfo.data.distance_km)} km.</p>}
    </div>}

  </>
}
