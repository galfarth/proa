import { useQueries, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../services/api'
import { useDebouncedValue } from '../master-data/useDebouncedValue'
import { errorMessage, request } from './api'
import { money, quantity } from './format'
import type { Operation } from './types'
import type { VehicleOption } from './vehicleOptions'

type Reference = { vehicle_type: string; per_vehicle: string; payload_t: string | null; vehicles: number | null; total: string | null; per_ton: string | null; regulation: string; exclusions: string; requires_revalidation: boolean; validity_note: string }
type Answer = { distance_km: string | null; cargo_type: string; cargo_types: string[]; reference: Reference | null }

/** What one vehicle costs at the floor; the whole load is a detail on demand. */
function VehicleFloor({ reference, offered, demand }: { reference: Reference; /** Carrier's price per ton. */ offered: number; demand: Operation }) {
  const gap = reference.per_ton && offered > 0 ? Math.round((offered - Number(reference.per_ton)) * 100) / 100 : null
  return <section className="proposal-floor__vehicle" aria-label={`Piso com ${reference.vehicle_type}`}>
    <h4>{reference.vehicle_type}</h4>
    <dl>
      <div><dt>Por viagem{reference.payload_t && ` (até ${quantity(reference.payload_t)} t)`}</dt><dd>{money(reference.per_vehicle)}</dd></div>
      {reference.per_ton && <div><dt>Por tonelada</dt><dd>{money(reference.per_ton)}/t</dd></div>}
    </dl>
    {gap != null && <p role="status" className={`proposal-floor__verdict${gap < 0 ? ' proposal-floor__verdict--below' : ''}`}>
      {gap === 0 ? 'Sua proposta é igual ao piso' : `Sua proposta está ${money(String(Math.abs(gap)))}/t ${gap > 0 ? 'acima' : 'abaixo'} do piso`}
    </p>}
    {reference.total && <details><summary>Ver para {quantity(demand.volume)} t</summary><p>{reference.vehicles} {reference.vehicles === 1 ? 'viagem' : 'viagens'}, total de {money(reference.total)}.</p></details>}
  </section>
}

/**
 * The carrier's price next to the ANTT minimum freight of the same operation,
 * once for each chosen vehicle. The floor is a regulatory reference, not a market price, and is not saved.
 */
export function ProposalFloor({ opportunityId, demand, vehicles, total, cargo, onCargo }: {
  opportunityId: string; demand: Operation; vehicles: VehicleOption[]; total: number
  /** Cargo type chosen by the carrier; empty uses the one implied by the packaging. */
  cargo: string; onCargo: (cargo: string) => void
}) {
  const [typedKm, setTypedKm] = useState('')
  const typed = useDebouncedValue(typedKm)
  const ask = (params: URLSearchParams) => ({
    queryKey: ['proposal-floor', opportunityId, params.toString()], retry: false, staleTime: 60_000,
    queryFn: ({ signal }: { signal: AbortSignal }) => request<Answer>(`/opportunities/${opportunityId}/antt-reference?${params}`, undefined, undefined, signal),
  })
  // What the shipper stated. Kept apart so the fields stay put while the floors reload.
  const { data: stated, error, isPending } = useQuery(ask(new URLSearchParams()))
  const km = stated?.distance_km ?? (Number(typed) > 0 && Number(typed) <= 100_000 ? typed : '')
  const cargoType = cargo || stated?.cargo_type || ''
  const choices: (VehicleOption | undefined)[] = vehicles.length ? vehicles : [undefined]
  const floors = useQueries({
    queries: choices.map(vehicle => {
      const params = new URLSearchParams()
      if (vehicle) params.set('vehicle_type_id', vehicle.typeId)
      if (vehicle?.capability) params.set('capacity_t', vehicle.capability.capacity_t)
      if (cargo) params.set('cargo_type', cargo)
      if (stated && !stated.distance_km && km) params.set('distance_km', km)
      return { ...ask(params), enabled: !!km && !!cargoType }
    }),
  })
  const reference = floors.find(floor => floor.data?.reference)?.data?.reference
  const perTon = demand.unit === 't' && total > 0 ? total / Number(demand.volume) : 0

  return <aside className="proposal-floor" aria-label="Comparação com o piso mínimo ANTT">
    <div className="proposal-floor__price"><small>Sua proposta</small><strong>{total > 0 ? money(String(total)) : 'Informe o valor'}</strong>{perTon > 0 && <span>{money(String(perTon))}/t × {quantity(demand.volume)} t</span>}</div>
    <h3>Piso mínimo ANTT</h3>
    {!stated && <p role="status">{isPending ? 'Calculando…' : errorMessage(error)}</p>}
    {stated && !stated.distance_km && <label className="proposal-floor__field"><span>Distância da rota (km)</span><input type="number" min="1" max="100000" step="any" inputMode="decimal" placeholder="Ex.: 850" value={typedKm} onChange={event => setTypedKm(event.target.value)} /><small>O embarcador não informou. Usada só para calcular o piso.</small></label>}
    {stated && <label className="proposal-floor__field"><span>Tipo de carga</span><select value={cargoType} onChange={event => onCargo(event.target.value)}><option value="">Selecione</option>{stated.cargo_types.map(type => <option key={type}>{type}</option>)}</select></label>}
    {stated && (!km || !cargoType) ? <p role="status">Informe {[!km && 'a distância', !cargoType && 'o tipo de carga'].filter(Boolean).join(' e ')} para ver o piso{vehicles.length > 1 ? ' de cada veículo' : ''}.</p>
      : stated && floors.map((floor, index) => {
        const choice = choices[index], key = choice?.key ?? 'reference'
        if (floor.data?.reference) return <VehicleFloor key={key} reference={floor.data.reference} offered={perTon} demand={demand} />
        return <p key={key} role="status">{choice && <strong>{choice.name}: </strong>}{floor.isPending ? 'calculando…' : floor.error instanceof ApiError && floor.error.status === 422 && floor.error.detail ? floor.error.detail : floor.error ? errorMessage(floor.error) : 'Selecione um veículo para ver o piso.'}</p>
      })}
    {reference && <p>{stated?.distance_km && `${quantity(stated.distance_km)} km informados pelo embarcador. `}{reference.exclusions}{reference.requires_revalidation ? ` ${reference.validity_note}` : ''}</p>}
  </aside>
}
