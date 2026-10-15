import { quantity } from '../quotation/format'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useOrganization } from '../organization/useOrganization'
import { request, useResource } from '../quotation/api'
import { Field, Heading, State } from '../quotation/ui'
import type { Demand, Page } from '../quotation/types'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import '../quotation/quotation.css'
type Prospect = { carrier_company_id: string; carrier_name: string; routes: string[]; proposal_count: number; contract_count: number; historical_capacity: string | null; declared_capacity?: string | null; coverage_states?: string[]; explanation: string; availability_note: string }
export function ProspectingPage() {
  const org = useOrganization()
  return <ProspectingForm key={org.scopeKey} company={org.activeCompany?.id} branch={org.activeBranch?.id} />
}
function ProspectingForm({ company, branch }: { company?: string; branch?: string }) {
  const [filters, setFilters] = useState<Record<string, string>>({}), [applied, setApplied] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1), [bid, setBid] = useState(''), [inviting, setInviting] = useState<Prospect>(), [success, setSuccess] = useState('')
  const scope = new URLSearchParams({ company_id: company ?? '', branch_id: branch ?? '' })
  const data = useResource<{ items: Prospect[]; total: number }>(company && branch ? `/prospecting?${scope}&${new URLSearchParams(applied)}&page=${page}` : null)
  const demands = useResource<Page<Demand>>(company && branch ? `/demands?${scope}&page_size=100` : null)
  const bids = demands.data?.items.flatMap(d => d.bids.filter(b => ['DRAFT', 'OPEN'].includes(b.status)).map(b => ({ ...b, route: `${d.origin} → ${d.destination}` }))) ?? []
  function change(key: string, value: string) { setFilters(f => ({ ...f, [key]: value })) }
  return <section className="quote-page"><Heading title="Prospecção de transportadoras" subtitle="Encontre parceiros por cobertura cadastrada e histórico autorizado da sua filial." />
    <form className="quote-panel" onSubmit={e => { e.preventDefault(); setPage(1); setApplied(Object.fromEntries(Object.entries(filters).filter(([,v]) => v))) }}><div className="quote-grid">
      <Field label="Origem" value={filters.origin ?? ''} onChange={e => change('origin', e.target.value)} /><Field label="Destino" value={filters.destination ?? ''} onChange={e => change('destination', e.target.value)} />
      <SearchableSelect resource="products" label="Produto" companyId={company} value={filters.product_id ?? ''} onChange={r => change('product_id', r?.id ?? '')} />
      <SearchableSelect resource="vehicle-types" label="Tipo de veículo" value={filters.vehicle_type_id ?? ''} onChange={r => change('vehicle_type_id', r?.id ?? '')} />
      <Field label="Capacidade mínima (t)" type="number" min="0.001" step="0.001" value={filters.capacity_min ?? ''} onChange={e => change('capacity_min', e.target.value)} />
      <Field label="Estado (UF)" maxLength={2} value={filters.state ?? ''} onChange={e => change('state', e.target.value.toUpperCase())} />
      <Field label="Disponibilidade registrada" type="date" value={filters.available_on ?? ''} onChange={e => change('available_on', e.target.value)} />
    </div><div className="quote-actions"><Button variant="outline" onClick={() => { setFilters({}); setApplied({}); setPage(1) }}>Limpar</Button><Button type="submit" disabled={!company || !branch}>Buscar transportadoras</Button></div></form>
    <section className="quote-panel"><Field label="Bid para convite"><select value={bid} onChange={e => setBid(e.target.value)}><option value="">Selecione um Bid da operação</option>{bids.map(b => <option key={b.id} value={b.id}>{b.code} • {b.route}</option>)}</select></Field><p className="quote-caption">Somente Bids em preparação ou recebendo propostas. Ordenação por contratos e propostas anteriores; capacidade histórica precisa ser reconfirmada.</p></section>
    {success && <p role="status">{success}</p>}
    {data.loading || data.error || !data.data?.items.length ? <State loading={data.loading} error={data.error} retry={data.reload}>Nenhuma transportadora encontrada no histórico autorizado.</State> : <div className="quote-table-wrap"><table className="quote-table"><thead><tr><th>Transportadora</th><th>Rotas relacionadas</th><th>Propostas</th><th>Contratos</th><th>Capacidade</th><th>Ação</th></tr></thead><tbody>{data.data.items.map(row => <tr key={row.carrier_company_id}><td><strong>{row.carrier_name}</strong><p className="quote-caption">{row.explanation}</p><p className="quote-caption">Cobertura: {row.coverage_states?.join(", ") || "Não informada"}</p></td><td>{row.routes.slice(0, 3).join('; ')}</td><td>{row.proposal_count}</td><td>{row.contract_count}</td><td>{row.declared_capacity && <p>Declarada: {quantity(row.declared_capacity)} t</p>}<small>Histórica: </small>{row.historical_capacity ? `${quantity(row.historical_capacity)} t` : "Não informada"}</td><td><Button disabled={!bid} onClick={() => setInviting(row)}>Convidar para Bid</Button></td></tr>)}</tbody></table><div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page} • {data.data.total} transportadoras</span><Button variant="outline" disabled={page * 20 >= data.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></div>}
    {inviting && <ActionReviewDialog title="Convidar transportadora" confirmLabel="Confirmar convite" onClose={() => setInviting(undefined)} onConfirm={async () => { await request(`/bids/${bid}/invitations`, { carrier_company_id: inviting.carrier_company_id }); setSuccess(`Convite registrado para ${inviting.carrier_name}.`); setInviting(undefined) }}><p>{inviting.carrier_name} terá acesso à oportunidade quando o Bid estiver publicado.</p></ActionReviewDialog>}
  </section>
}
