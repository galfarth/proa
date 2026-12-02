import { ActiveFilters } from '../../components/ui/ActiveFilters'
import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { AppIcon } from '../../components/ui/AppIcon'
import type { AppLayoutContext } from '../../layouts/app/AppLayout'
import { useResource } from './api'
import { FilterDrawer } from './FilterDrawer'
import { statuses } from './statuses'
import type { Demand, ListKind, Opportunity, Page, Proposal } from './types'
import { Badge, Field, Heading, State } from './ui'
import { dateLabel, labels, money } from './format'
import './quotation.css'
import { useOrganization } from '../organization/useOrganization'
import { deadlineHint } from './deadline'
const titles = { demands: ['Demandas e Bids', 'Gerencie suas demandas de transporte e acompanhe as cotações.'], opportunities: ['Oportunidades', 'Encontre cotações disponíveis para sua transportadora.'], proposals: ['Minhas propostas', 'Acompanhe as propostas enviadas pela sua transportadora.'] }
export function ListPage({ kind }: { kind: ListKind }) {
  const org = useOrganization()
  const [params, setParams] = useSearchParams()
  const { query } = useOutletContext<AppLayoutContext>()
  const [drawer, setDrawer] = useState(false)
  const filters = Object.fromEntries(params.entries())
  const effective = new URLSearchParams(params)
  if (org.activeCompany) effective.set('company_id', org.activeCompany.id)
  if (org.activeBranch) effective.set('branch_id', org.activeBranch.id)
  if (query && !params.has('q')) effective.set('q', query)
  const data = useResource<Page<Demand | Opportunity | Proposal>>(org.activeCompany && org.activeBranch ? `/${kind === 'proposals' ? 'me/proposals' : kind}?${effective}` : null)
  const update = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); next.delete('page'); setParams(next, { replace: true }) }
  const count = Object.entries(filters).filter(([key, value]) => value && !['q', 'page'].includes(key)).length
  if (!org.activeCompany || !org.activeBranch) return <State>Selecione a empresa e a filial na barra superior.</State>
  return <section className="quote-page"><Heading title={titles[kind][0]} subtitle={titles[kind][1]} />
    <div className="quote-toolbar"><Field label="Buscar" type="search" placeholder="Buscar por código, rota ou produto" value={params.get('q') ?? query} onChange={e => update('q', e.target.value)} /><Button variant="outline" onClick={() => setDrawer(true)}>Filtros{count ? ` (${count})` : ''}</Button><div className="quote-actions">{kind === 'demands' ? <Link className="button button--primary" to="/app/demands/new"><AppIcon name="plus" />Nova demanda</Link> : <Link className="quote-link" to={kind === 'opportunities' ? '/carrier/proposals' : '/carrier/opportunities'}>{kind === 'opportunities' ? 'Minhas propostas' : 'Ver oportunidades'}</Link>}</div></div>
    <nav className="quote-tabs" aria-label="Status"><button className={!filters.status ? 'active' : ''} onClick={() => update('status', '')}>Todas ({Object.values(data.data?.counts ?? {}).reduce((a, b) => a + b, 0)})</button>{statuses[kind].map(s => <button key={s} className={filters.status === s ? 'active' : ''} onClick={() => update('status', s)}>{labels[s]} ({data.data?.counts[s] ?? 0})</button>)}</nav>
    <ActiveFilters filters={filters} onChange={value => setParams(value, { replace: true })} />
    <div className="quote-table-wrap">{data.loading || data.error ? <State loading={data.loading} error={data.error} retry={data.reload} /> : data.data?.items.length ? <table className="quote-table"><thead><tr><th>ID</th><th>ROTA / PRODUTO</th><th>VOLUME</th><th>STATUS</th><th>{kind === 'demands' ? 'PROPOSTAS' : kind === 'proposals' ? 'VALOR TOTAL' : 'EMBARCADOR'}</th><th>{kind === 'proposals' ? 'ENVIO' : 'PRAZO / ATUALIZAÇÃO'}</th><th><span className="sr-only">Ações</span></th></tr></thead><tbody>{data.data.items.map(item => {
      const demand = 'demand' in item ? item.demand : item
      const href = kind === 'demands' ? `/app/demands/${item.id}` : `/carrier/opportunities/${'bid_id' in item ? item.bid_id : item.id}`
      return <tr key={item.id}><td><Link className="quote-link" to={href}>{item.code}</Link></td><td><strong>{demand.origin} → {demand.destination}</strong><small>{demand.product} • {demand.packaging}</small></td><td>{Number(demand.volume).toLocaleString('pt-BR')} {demand.unit}</td><td><Badge status={item.status} /></td><td>{'proposal_count' in item ? item.proposal_count : 'freight_value' in item ? money(item.freight_value) : demand.company_name}</td><td>{dateLabel('deadline' in item ? item.deadline : item.created_at)}{kind === 'opportunities' && 'deadline' in item && item.status === 'OPEN' && <DeadlineHint deadline={item.deadline} />}</td><td>{kind === 'opportunities' && 'my_proposals' in item ? <OpportunityAction item={item} href={href} /> : <Link className="quote-link" to={href}>Ver detalhes</Link>}</td></tr>
    })}</tbody></table> : <State>{effective.size ? 'Nenhum resultado para esta consulta.' : kind === 'demands' ? 'Nenhuma demanda cadastrada. Crie sua primeira demanda.' : kind === 'opportunities' ? 'Nenhuma oportunidade disponível para sua empresa.' : 'Você ainda não enviou propostas.'}</State>}
    {data.data && <footer className="quote-pagination"><span>{data.data.total} registro(s)</span><div className="quote-actions"><Button variant="outline" disabled={data.data.page <= 1} onClick={() => setParams({ ...filters, page: String(data.data!.page - 1) })}>Anterior</Button><span>Página {data.data.page}</span><Button variant="outline" disabled={data.data.page * data.data.page_size >= data.data.total} onClick={() => setParams({ ...filters, page: String(data.data!.page + 1) })}>Próxima</Button></div></footer>}</div>
    {drawer && <FilterDrawer kind={kind} value={filters} close={() => setDrawer(false)} apply={values => setParams(Object.fromEntries(Object.entries(values).filter(([, v]) => v)))} />}
  </section>
}

function DeadlineHint({ deadline }: { deadline: string }) {
  const hint = deadlineHint(deadline)
  return <small className={`quote-deadline quote-deadline--${hint.tone}`}>{hint.label}</small>
}

/** Carrier next step: send a proposal while the Bid is open, or show that one was sent. */
function OpportunityAction({ item, href }: { item: Opportunity; href: string }) {
  if (item.my_proposals.length) return <span className="quote-row-actions"><span className="quote-sent">Proposta enviada</span><Link className="quote-link" to={href}>Ver detalhes</Link></span>
  const open = item.status === 'OPEN' && deadlineHint(item.deadline).tone !== 'closed'
  return <span className="quote-row-actions">{open && <Link className="button button--primary quote-row-cta" to={`${href}/proposal`}>Enviar proposta</Link>}<Link className="quote-link" to={href}>Ver detalhes</Link></span>
}
