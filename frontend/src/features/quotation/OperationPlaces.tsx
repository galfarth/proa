import type { Operation } from './types'
import './operation-places.css'

/** Where the load is picked up and where it is finally delivered. */
export function OperationPlaces({ demand }: { demand: Operation }) {
  const places = [
    { label: 'Local de coleta', name: demand.origin, place: demand.catalog_references?.origin_location_id },
    { label: 'Local de entrega final', name: demand.destination, place: demand.catalog_references?.destination_location_id },
  ]
  return <dl className="operation-places">{places.map(({ label, name, place }) => <div key={label}>
    <dt>{label}</dt>
    <dd>{place?.city || name}{place?.city && <small>{name}</small>}{place?.address && <small>{place.address}</small>}</dd>
  </div>)}</dl>
}
