import { useState } from 'react'
import { Loading } from '../../../components/feedback/Loading'
import { Button } from '../../../components/ui/Button'
import { useOrganization } from '../../organization/useOrganization'
import { useResource } from '../../quotation/api'
import { brl, monthLabel } from './format'
import type { HistoryRoutes } from './types'

type Place = { name: string; city?: string | null; state?: string | null; is_active: boolean }

const LISTED = 6
const placeKey = (city?: string | null, state?: string | null) => `${city}/${state}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')

/** Surveyed prices of the routes that start or end in a city where the company has a place. */
export function OwnRoutes() {
  const companyId = useOrganization().activeCompany?.id
  const history = useResource<HistoryRoutes>('/intelligence/market-estimates/history')
  const warehouses = useResource<Place[]>(companyId ? `/operational/warehouses?company_id=${companyId}` : null)
  const locations = useResource<{ items: Place[] }>(companyId ? `/locations?company_id=${companyId}&active=true&page_size=100` : null)
  const [all, setAll] = useState(false)
  if (history.loading || warehouses.loading || locations.loading) return <section className="predictive-panel"><Loading title="Buscando as rotas dos seus locais" /></section>
  if (!history.data?.routes || !warehouses.data || !locations.data) return null

  const places = new Map<string, { name: string; warehouse: boolean }>()
  const register = (rows: Place[], warehouse: boolean) => rows.forEach(row => {
    const key = placeKey(row.city, row.state)
    if (row.is_active && !places.has(key)) places.set(key, { name: row.name, warehouse })
  })
  register(warehouses.data, true)
  register(locations.data.items, false)

  const routes = history.data.routes.flatMap(route => {
    const origin = places.get(placeKey(route.origin_city, route.origin_state))
    const destination = places.get(placeKey(route.destination_city, route.destination_state))
    if (!origin && !destination) return []
    // Loading at an own warehouse comes first, then unloading at one, then the other places.
    const rank = origin?.warehouse ? 0 : destination?.warehouse ? 1 : 2
    return [{ route, place: rank === 1 ? destination! : origin ?? destination!, rank }]
  }).sort((a, b) => a.rank - b.rank || b.route.last_month.localeCompare(a.route.last_month))

  return <section className="predictive-panel" aria-labelledby="own-routes-title">
    <header className="predictive-panel__head"><div>
      <h2 id="own-routes-title">Rotas dos seus locais</h2>
      <p>{routes.length ? 'Último preço pesquisado pela CONAB nas rotas que passam pelas cidades dos seus armazéns e locais cadastrados. Não é uma previsão.' : 'A pesquisa da CONAB não tem rotas nas cidades dos seus armazéns e locais cadastrados.'}</p>
    </div></header>
    {routes.length > 0 && <ul className="predictive-routes">{(all ? routes : routes.slice(0, LISTED)).map(({ route, place }) => <li key={route.route_id} className="predictive-route predictive-route--own">
      <div className="predictive-route__name">
        <strong>{route.origin_city}/{route.origin_state} → {route.destination_city}/{route.destination_state}</strong>
        <small>{place.warehouse ? 'Armazém' : 'Local'}: {place.name}</small>
      </div>
      <div className="predictive-route__price">
        <strong>{brl(route.last_price_brl_t)}<small>/t</small></strong>
        <small>Pesquisa de {monthLabel(route.last_month)}</small>
      </div>
    </li>)}</ul>}
    {routes.length > LISTED && <Button type="button" variant="outline" className="predictive-more" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver todas (${routes.length})`}</Button>}
  </section>
}
