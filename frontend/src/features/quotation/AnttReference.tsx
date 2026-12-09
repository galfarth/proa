import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getCatalogRecord } from '../master-data/api'
import type { MasterDataRecord } from '../master-data/types'
import { ApiError } from '../../services/api'
import { errorMessage, request, useResource } from './api'
import { money, quantity } from './format'

type Reference = {
  cargo_type: string; vehicle_type: string; axle_count: number; distance_km: string; CCD: string; CC: string
  per_vehicle: string; payload_t: string | null; payload_source: 'DEMAND_MINIMUM' | 'TYPICAL' | 'TYPICAL_FALLBACK' | null
  vehicles: number | null; total: string | null; per_ton: string | null; warning?: string
  version: string; regulation: string; requires_revalidation: boolean; validity_note: string; exclusions: string
}
type Demand = { company_id: string; distance_km: string; packaging_id: string; vehicle_type_id: string; loading_date: string; volume: string; unit: string; minimum_vehicle_capacity_t: string; target_value: string; pricing_basis: string }

const payloadSources = { DEMAND_MINIMUM: 'capacidade mínima por veículo da demanda', TYPICAL: 'carga típica do veículo', TYPICAL_FALLBACK: 'carga típica do veículo' }

/** ANTT coefficients keep their own precision, written the Brazilian way. */
function coefficient(value: string) { return Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 4 }) }

/** ANTT cargo type suggested by how the packaging carries the load; always editable. */
function suggestedCargo(packaging?: MasterDataRecord) {
  if (!packaging) return ''
  if (packaging.packaging_kind === 'BULK') return packaging.measurement_dimension === 'VOLUME' ? 'Granel líquido' : 'Granel sólido'
  if (packaging.packaging_kind === 'UNITIZED') return 'Carga Geral'
  return ''
}

function useDebounced<T>(value: T, delay = 400) {
  const [current, setCurrent] = useState(value)
  useEffect(() => { const timer = setTimeout(() => setCurrent(value), delay); return () => clearTimeout(timer) }, [value, delay])
  return current
}

/**
 * Regulatory floor (ANTT minimum freight) for the demand being created, shown
 * only as a reference. It is not a market price and is not saved in the demand.
 */
export function AnttReference({ form }: { form: Demand }) {
  const packaging = useQuery({ queryKey: ['demand-packaging', form.company_id, form.packaging_id], enabled: !!form.packaging_id, queryFn: ({ signal }) => getCatalogRecord('packagings', form.packaging_id, { company_id: form.company_id }, signal) })
  const coefficients = useResource<{ tables: Record<string, { cargo_type: string; axle_count: number }[]> }>('/intelligence/antt/coefficients')
  const vehicles = useResource<{ items: MasterDataRecord[] }>('/vehicle-types?active=true&page_size=100')
  const cargoTypes = [...new Set((coefficients.data?.tables.A ?? []).map(row => row.cargo_type))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const withAxles = (vehicles.data?.items ?? []).filter(vehicle => vehicle.axle_count && vehicle.category !== 'TRACTOR')
  const fallbackVehicle = withAxles.find(vehicle => vehicle.category === 'COMBINATION' && vehicle.axle_count === 5) ?? withAxles[0]

  const [cargo, setCargo] = useState(''), [vehicleId, setVehicleId] = useState('')
  const km = form.distance_km
  const cargoType = cargo || suggestedCargo(packaging.data)
  const vehicle = vehicleId || withAxles.find(item => item.id === form.vehicle_type_id)?.id || fallbackVehicle?.id || ''
  const tonnes = form.unit.trim().toLowerCase() === 't'
  const input = useDebounced({ km, cargoType, vehicle, date: form.loading_date, volume: tonnes ? form.volume : '', minimum: form.minimum_vehicle_capacity_t })
  const ready = Number(input.km) > 0 && !!input.cargoType && !!input.vehicle && !!input.date
  const reference = useQuery({
    queryKey: ['antt-demand-reference', input], enabled: ready, retry: false,
    queryFn: ({ signal }) => request<Reference>('/intelligence/antt/demand-reference', { operation_date: input.date, cargo_type: input.cargoType, vehicle_type_id: input.vehicle, distance_km: input.km, volume_t: Number(input.volume) > 0 ? input.volume : null, minimum_capacity_t: Number(input.minimum) > 0 ? input.minimum : null }, 'POST', signal),
  })
  const data = ready ? reference.data : undefined
  const target = Number(form.target_value)
  const below = data?.total && target > 0 && target < Number(data.total)

  return <aside className="antt-reference" aria-label="Piso mínimo ANTT de referência">
    <header><span className="antt-reference__eyebrow">REFERÊNCIA REGULATÓRIA</span><h3>Piso mínimo ANTT</h3><p>Base para avaliar as propostas. Não é o preço de mercado e não é enviado às transportadoras.</p></header>
    <div className="antt-reference__inputs">
      <label className="quote-field"><span>Tipo de carga ANTT</span><select aria-label="Tipo de carga ANTT" value={cargoType} onChange={event => setCargo(event.target.value)}><option value="">Selecione</option>{cargoTypes.map(item => <option key={item} value={item}>{item}</option>)}</select>{!cargo && cargoType && <small>Sugerido pela embalagem</small>}</label>
      <label className="quote-field antt-reference__wide"><span>Veículo de referência</span><select aria-label="Veículo de referência" value={vehicle} onChange={event => setVehicleId(event.target.value)}>{withAxles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{!vehicleId && !form.vehicle_type_id && fallbackVehicle && <small>A demanda não exige veículo; usando {fallbackVehicle.name}</small>}</label>
    </div>
    {!form.loading_date ? <p className="antt-reference__empty">Informe a data de carregamento na etapa Operação.</p>
      : !ready ? <p className="antt-reference__empty">Informe a distância na etapa Operação e o tipo de carga para calcular.</p>
        : reference.isError ? <p className="quote-field-error" role="alert">{(reference.error instanceof ApiError && reference.error.fieldErrors.minimum_capacity_t) || errorMessage(reference.error)}</p>
          : !data ? <p className="antt-reference__empty" role="status">Calculando…</p>
            : <div className="antt-reference__result" role="status">
              <div className="antt-reference__main"><small>Piso por veículo</small><strong>{money(data.per_vehicle)}</strong><span>{quantity(data.distance_km)} km × CCD {coefficient(data.CCD)} + CC {coefficient(data.CC)} · {data.axle_count} eixos</span></div>
              {data.total ? <dl className="antt-reference__facts">
                <div><dt>Veículos estimados</dt><dd>{data.vehicles} × até {quantity(data.payload_t!)} t</dd></div>
                <div><dt>Piso total estimado</dt><dd>{money(data.total)}</dd></div>
                <div><dt>Equivalente por tonelada</dt><dd>{money(data.per_ton!)}/t</dd></div>
              </dl> : data.warning ? <p className="antt-reference__warning" role="alert">{data.warning}</p> : <p className="antt-reference__empty">{tonnes ? 'Sem carga típica para este veículo: informe a capacidade mínima por veículo para estimar o total.' : 'O total estimado é calculado para volumes em toneladas.'}</p>}
              {data.payload_source === 'TYPICAL_FALLBACK' && data.payload_t && <p className="antt-reference__warning" role="alert">A capacidade informada na demanda estava fora do esperado; usamos a carga típica do veículo ({quantity(data.payload_t)} t).</p>}
              {data.payload_source && <p className="quote-caption">Veículos estimados pela {payloadSources[data.payload_source]}.</p>}
              {below && <p className="antt-reference__warning" role="alert">O valor-alvo ({money(form.target_value)}) está abaixo do piso total estimado.</p>}
              <p className="quote-caption">{data.regulation} · Tabela A (composição, operação convencional). {data.exclusions}{data.requires_revalidation ? ` ${data.validity_note}` : ''}</p>
            </div>}
  </aside>
}
