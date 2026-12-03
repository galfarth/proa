import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../services/api'
import { useDebouncedValue } from '../master-data/useDebouncedValue'
import { errorMessage, request } from './api'
import { money, quantity } from './format'
import type { Operation } from './types'
import type { VehicleOption } from './vehicleOptions'

type Reference = { vehicle_type: string; per_vehicle: string; payload_t: string | null; vehicles: number | null; total: string | null; per_ton: string | null; regulation: string; exclusions: string; requires_revalidation: boolean; validity_note: string }
type Answer = { distance_km: string | null; cargo_type: string; cargo_types: string[]; reference: Reference | null }

/** Distance and cargo type typed by the carrier when the demand does not state them. */
export type FloorInputs = { distance: string; cargo: string }

/**
 * The carrier's price next to the ANTT minimum freight of the same operation.
 * The floor is a regulatory reference, not a market price, and is not saved.
 */
export function ProposalFloor({ opportunityId, demand, vehicle, total, inputs, onInputs }: {
  opportunityId: string; demand: Operation; vehicle?: VehicleOption; total: number
  inputs: FloorInputs; onInputs: (inputs: FloorInputs) => void
}) {
  const [adjusting, setAdjusting] = useState(false)
  const distance = useDebouncedValue(inputs.distance, 400)
  const params = new URLSearchParams()
  if (vehicle) params.set('vehicle_type_id', vehicle.typeId)
  if (vehicle?.capability) params.set('capacity_t', vehicle.capability.capacity_t)
  if (Number(distance) > 0) params.set('distance_km', distance)
  if (inputs.cargo) params.set('cargo_type', inputs.cargo)
  const floor = useQuery<Answer>({
    queryKey: ['proposal-floor', opportunityId, params.toString()], retry: false, staleTime: 60_000,
    queryFn: ({ signal }) => request<Answer>(`/opportunities/${opportunityId}/antt-reference?${params}`, undefined, undefined, signal),
    placeholderData: previous => previous,
  })
  const data = floor.data, reference = data?.reference
  const missing = !!data && (!data.distance_km || !data.cargo_type)
  const minimum = Number(reference?.total ?? 0)
  const gap = total - minimum
  const perTon = demand.unit === 't' && total > 0 ? total / Number(demand.volume) : 0

  return <aside className="proposal-floor" aria-label="Comparação com o piso mínimo ANTT">
    <div className="proposal-floor__price"><small>Sua proposta</small><strong>{total > 0 ? money(String(total)) : 'Informe o valor'}</strong>{perTon > 0 && <span>{money(String(perTon))}/t × {quantity(demand.volume)} t</span>}</div>
    {total > 0 && minimum > 0 && <p role="status" className={`proposal-floor__verdict${gap < 0 ? ' proposal-floor__verdict--below' : ''}`}>
      <strong>{gap === 0 ? 'Igual ao piso mínimo' : `${money(String(Math.abs(gap)))} ${gap > 0 ? 'acima' : 'abaixo'} do piso`}</strong>
      <span>{gap < 0 ? `${Math.abs(gap / minimum * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% a menos que o mínimo da ANTT. Revise o valor.` : `${(gap / minimum * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% sobre o mínimo da ANTT.`}</span>
    </p>}
    <h3>Piso mínimo ANTT</h3>
    {floor.isPending ? <p role="status">Calculando…</p>
      : floor.isError ? <p role="status">{floor.error instanceof ApiError && floor.error.status === 422 ? 'A tabela ANTT não tem valor para este veículo, carga ou data.' : errorMessage(floor.error)}</p>
        : reference ? <>
          <dl>
            {reference.total && <div><dt>Total da operação</dt><dd>{money(reference.total)}</dd></div>}
            {reference.per_ton && <div><dt>Por tonelada</dt><dd>{money(reference.per_ton)}/t</dd></div>}
            <div><dt>Por viagem</dt><dd>{money(reference.per_vehicle)}</dd></div>
            {reference.vehicles && reference.payload_t && <div><dt>Viagens</dt><dd>{reference.vehicles} × até {quantity(reference.payload_t)} t</dd></div>}
          </dl>
          <p>{reference.vehicle_type}, {quantity(data!.distance_km!)} km, {data!.cargo_type.toLocaleLowerCase('pt-BR')}. {reference.exclusions}{reference.requires_revalidation ? ` ${reference.validity_note}` : ''}</p>
        </> : <p>Informe os dados abaixo para calcular o piso desta rota.</p>}
    {data && (missing || adjusting
      ? <div className="proposal-floor__inputs">
        <label><span>Distância (km)</span><input type="number" min="1" inputMode="numeric" value={inputs.distance} placeholder={data.distance_km ?? ''} onChange={event => onInputs({ ...inputs, distance: event.target.value })} /></label>
        <label><span>Tipo de carga</span><select value={inputs.cargo || data.cargo_type} onChange={event => onInputs({ ...inputs, cargo: event.target.value })}><option value="">Selecione</option>{data.cargo_types.map(type => <option key={type}>{type}</option>)}</select></label>
      </div>
      : <button type="button" className="proposal-floor__adjust" onClick={() => setAdjusting(true)}>Ajustar distância ou carga</button>)}
  </aside>
}
