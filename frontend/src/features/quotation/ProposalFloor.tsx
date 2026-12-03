import { useQueries } from '@tanstack/react-query'
import { ApiError } from '../../services/api'
import { errorMessage, request } from './api'
import { money, quantity } from './format'
import type { Operation } from './types'
import type { VehicleOption } from './vehicleOptions'

type Reference = { vehicle_type: string; per_vehicle: string; payload_t: string | null; vehicles: number | null; total: string | null; per_ton: string | null; regulation: string; exclusions: string; requires_revalidation: boolean; validity_note: string }
type Answer = { distance_km: string | null; cargo_type: string; cargo_types: string[]; reference: Reference | null }

const percent = (value: number) => `${Math.abs(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

function VehicleFloor({ reference, total }: { reference: Reference; total: number }) {
  const minimum = Number(reference.total ?? 0)
  const gap = total - minimum
  return <section className="proposal-floor__vehicle" aria-label={`Piso com ${reference.vehicle_type}`}>
    <h4>{reference.vehicle_type}</h4>
    {total > 0 && minimum > 0 && <p role="status" className={`proposal-floor__verdict${gap < 0 ? ' proposal-floor__verdict--below' : ''}`}>
      <strong>{gap === 0 ? 'Igual ao piso mínimo' : `${money(String(Math.abs(gap)))} ${gap > 0 ? 'acima' : 'abaixo'} do piso`}</strong>
      <span>{gap < 0 ? `${percent(gap / minimum)} a menos que o mínimo da ANTT. Revise o valor.` : `${percent(gap / minimum)} sobre o mínimo da ANTT.`}</span>
    </p>}
    <dl>
      {reference.total && <div><dt>Total da operação</dt><dd>{money(reference.total)}</dd></div>}
      {reference.per_ton && <div><dt>Por tonelada</dt><dd>{money(reference.per_ton)}/t</dd></div>}
      <div><dt>Por viagem</dt><dd>{money(reference.per_vehicle)}</dd></div>
      {reference.vehicles && reference.payload_t && <div><dt>Viagens</dt><dd>{reference.vehicles} × até {quantity(reference.payload_t)} t</dd></div>}
    </dl>
  </section>
}

/**
 * The carrier's price next to the ANTT minimum freight of the same operation,
 * once for each chosen vehicle as if it carried the whole volume. The floor is a
 * regulatory reference, not a market price, and is not saved.
 */
export function ProposalFloor({ opportunityId, demand, vehicles, total, cargo, onCargo }: {
  opportunityId: string; demand: Operation; vehicles: VehicleOption[]; total: number
  /** Cargo type chosen by the carrier; empty uses the one implied by the packaging. */
  cargo: string; onCargo: (cargo: string) => void
}) {
  const choices: (VehicleOption | undefined)[] = vehicles.length ? vehicles : [undefined]
  const floors = useQueries({
    queries: choices.map(vehicle => {
      const params = new URLSearchParams()
      if (vehicle) params.set('vehicle_type_id', vehicle.typeId)
      if (vehicle?.capability) params.set('capacity_t', vehicle.capability.capacity_t)
      if (cargo) params.set('cargo_type', cargo)
      return {
        queryKey: ['proposal-floor', opportunityId, params.toString()], retry: false, staleTime: 60_000,
        queryFn: ({ signal }: { signal: AbortSignal }) => request<Answer>(`/opportunities/${opportunityId}/antt-reference?${params}`, undefined, undefined, signal),
      }
    }),
  })
  const data = floors.find(floor => floor.data)?.data
  const reference = floors.find(floor => floor.data?.reference)?.data?.reference
  const perTon = demand.unit === 't' && total > 0 ? total / Number(demand.volume) : 0

  return <aside className="proposal-floor" aria-label="Comparação com o piso mínimo ANTT">
    <div className="proposal-floor__price"><small>Sua proposta</small><strong>{total > 0 ? money(String(total)) : 'Informe o valor'}</strong>{perTon > 0 && <span>{money(String(perTon))}/t × {quantity(demand.volume)} t</span>}</div>
    <h3>Piso mínimo ANTT</h3>
    {vehicles.length > 1 && <p>Piso de cada veículo, se ele levar toda a carga.</p>}
    {data && !data.distance_km ? <p role="status">O embarcador não informou a distância desta rota, então o piso não pode ser calculado.</p>
      : data && !data.cargo_type ? <p role="status">Selecione o tipo de carga para calcular o piso.</p>
        : floors.map((floor, index) => {
          const name = choices[index]?.name
          if (floor.data?.reference) return <VehicleFloor key={choices[index]?.key ?? 'reference'} reference={floor.data.reference} total={total} />
          return <p key={choices[index]?.key ?? 'reference'} role="status">{name && <strong>{name}: </strong>}{floor.isPending ? 'calculando…' : floor.error instanceof ApiError && floor.error.status === 422 ? 'a tabela ANTT não tem valor para este veículo, carga ou data.' : errorMessage(floor.error)}</p>
        })}
    {data?.distance_km && <label className="proposal-floor__cargo"><span>Tipo de carga</span><select value={cargo || data.cargo_type} onChange={event => onCargo(event.target.value)}><option value="">Selecione</option>{data.cargo_types.map(type => <option key={type}>{type}</option>)}</select></label>}
    {reference && <p>{quantity(data!.distance_km!)} km informados pelo embarcador. {reference.exclusions}{reference.requires_revalidation ? ` ${reference.validity_note}` : ''}</p>}
  </aside>
}
