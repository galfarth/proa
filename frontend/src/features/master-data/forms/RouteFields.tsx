import { SearchableSelect } from '../SearchableSelect'
import { InputField, type FieldsProps } from './fields'
import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCatalogRecord } from '../api'
export function RouteFields(props: FieldsProps) {
  const originId = String(props.values.origin_location_id ?? '')
  const destinationId = String(props.values.destination_location_id ?? '')
  const origin = useQuery({ queryKey: ['route-endpoint', props.companyId, originId], enabled: !!originId, queryFn: ({ signal }) => getCatalogRecord('locations', originId, { company_id: props.companyId }, signal) })
  const destination = useQuery({ queryKey: ['route-endpoint', props.companyId, destinationId], enabled: !!destinationId, queryFn: ({ signal }) => getCatalogRecord('locations', destinationId, { company_id: props.companyId }, signal) })
  const previous = useRef(`${originId}:${destinationId}`)
  const { applyAuto, clearAuto } = props
  useEffect(() => {
    const key = `${originId}:${destinationId}`
    if (key !== previous.current) { previous.current = key; clearAuto?.('Rota') }
    if (origin.data?.is_active && destination.data?.is_active) applyAuto?.({ name: `${origin.data.name} → ${destination.data.name}` }, 'Rota')
  }, [originId, destinationId, origin.data, destination.data, applyAuto, clearAuto])
  return <><SearchableSelect resource="locations" companyId={props.companyId} label="Origem da rota" required value={String(props.values.origin_location_id ?? '')} onChange={r => props.set('origin_location_id', r?.id ?? null)} />
    <SearchableSelect resource="locations" companyId={props.companyId} label="Destino da rota" required value={String(props.values.destination_location_id ?? '')} onChange={r => props.set('destination_location_id', r?.id ?? null)} />
    <InputField {...props} field="distance_km" label="Distância (km)" type="number" /></>
}
