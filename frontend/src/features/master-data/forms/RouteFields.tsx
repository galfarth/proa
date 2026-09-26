import { SearchableSelect } from '../SearchableSelect'
import { InputField, type FieldsProps } from './fields'
export function RouteFields(props: FieldsProps) {
  return <><SearchableSelect resource="locations" companyId={props.companyId} label="Origem da rota" required value={String(props.values.origin_location_id ?? '')} onChange={r => props.set('origin_location_id', r?.id ?? null)} />
    <SearchableSelect resource="locations" companyId={props.companyId} label="Destino da rota" required value={String(props.values.destination_location_id ?? '')} onChange={r => props.set('destination_location_id', r?.id ?? null)} />
    <InputField {...props} field="distance_km" label="Distância (km)" type="number" /></>
}
