import { UFS } from '../../utils/uf'
import { quantity } from '../quotation/format'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useOrganization } from '../organization/useOrganization'
import { errorMessage, request, useResource } from '../quotation/api'
import { Field, Heading, State } from '../quotation/ui'
import type { Demand, Page } from '../quotation/types'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { MunicipalitySelect, type Municipality } from './MunicipalitySelect'
import '../quotation/quotation.css'
import './intelligence.css'
type Prospect = { carrier_company_id: string; carrier_name: string; routes: string[]; proposal_count: number; contract_count: number; historical_capacity: string | null; declared_capacity?: string | null; coverage_states?: string[]; coverage_is_test?: boolean; explanation: string; availability_note: string }
export function ProspectingPage() {
  const org = useOrganization()
  return <ProspectingForm key={org.scopeKey} company={org.activeCompany?.id} branch={org.activeBranch?.id} />
}
function ProspectingForm({ company, branch }: { company?: string; branch?: string }) {
  const [filters, setFilters] = useState<Record<string, string>>({}), [applied, setApplied] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1), [bid, setBid] = useState(''), [inviting, setInviting] = useState<Prospect[]>([]), [success, setSuccess] = useState('')
  const [selected, setSelected] = useState<Prospect[]>([])
  const [operationId, setOperationId] = useState(''), [reviewOperation, setReviewOperation] = useState(false)
  const [originMunicipality, setOriginMunicipality] = useState<Municipality>(), [destinationMunicipality, setDestinationMunicipality] = useState<Municipality>()
  const scope = new URLSearchParams({ company_id: company ?? '', branch_id: branch ?? '' })
  const data = useResource<{ items: Prospect[]; total: number; summary: { with_history: number; with_coverage: number; with_declared_capacity: number } }>(company && branch ? `/prospecting?${scope}&${new URLSearchParams(applied)}&page=${page}` : null)
  const demands = useResource<Page<Demand>>(company && branch ? `/demands?${scope}&page_size=100` : null)
  const bids = demands.data?.items.flatMap(d => d.bids.filter(b => ['DRAFT', 'OPEN'].includes(b.status)).map(b => ({ ...b, route: `${d.origin} → ${d.destination}` }))) ?? []
  function change(key: string, value: string) { setFilters(f => ({ ...f, [key]: value })) }
  function loadOperation() {
    const operation = demands.data?.items.find(item => item.id === operationId)
    if (!operation) return
    setFilters({ origin: operation.origin, destination: operation.destination, product_id: operation.product_id ?? '', vehicle_type_id: operation.vehicle_type_id ?? '', capacity_min: operation.minimum_vehicle_capacity_t ?? '' })
    setOriginMunicipality(undefined); setDestinationMunicipality(undefined)
    setReviewOperation(false)
  }
  return <section className="quote-page"><Heading title="Prospecção de transportadoras" subtitle="Encontre parceiros por cobertura cadastrada e histórico autorizado da sua filial." />
    <section className="quote-panel"><Field label="Carregar dados da operação"><select value={operationId} onChange={event => setOperationId(event.target.value)}><option value="">Selecione uma demanda</option>{demands.data?.items.map(item => <option key={item.id} value={item.id}>{item.code} • {item.origin} → {item.destination}</option>)}</select></Field><div className="quote-actions"><Button type="button" variant="outline" disabled={!operationId} onClick={() => Object.values(filters).some(Boolean) ? setReviewOperation(true) : loadOperation()}>Carregar dados da operação</Button></div><p className="quote-caption">São carregados apenas os dados disponíveis nos filtros de prospecção. Revise os critérios antes de buscar.</p></section>
    <form className="quote-panel" onSubmit={e => { e.preventDefault(); setPage(1); setApplied(Object.fromEntries(Object.entries(filters).filter(([,v]) => v))) }}><div className="quote-grid">
      {filters.origin && <Field label="Origem da operação" value={filters.origin} readOnly />}
      {filters.destination && <Field label="Destino da operação" value={filters.destination} readOnly />}
      <MunicipalitySelect required={false} label="Município de origem" value={originMunicipality} onChange={value => { setOriginMunicipality(value ?? undefined); setFilters(current => ({ ...current, origin: value?.city ?? '', origin_state: value?.state ?? '' })) }} />
      <MunicipalitySelect required={false} label="Município de destino" value={destinationMunicipality} onChange={value => { setDestinationMunicipality(value ?? undefined); setFilters(current => ({ ...current, destination: value?.city ?? '', destination_state: value?.state ?? '' })) }} />
      <Field label="UF de origem"><select value={filters.origin_state ?? ''} onChange={e => { setOriginMunicipality(undefined); setFilters(current => ({ ...current, origin: '', origin_state: e.target.value })) }}><option value="">Todas</option>{UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}</select></Field>
      <Field label="UF de destino"><select value={filters.destination_state ?? ''} onChange={e => { setDestinationMunicipality(undefined); setFilters(current => ({ ...current, destination: '', destination_state: e.target.value })) }}><option value="">Todas</option>{UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}</select></Field>
      <SearchableSelect resource="products" label="Produto" companyId={company} value={filters.product_id ?? ''} onChange={r => change('product_id', r?.id ?? '')} />
      <SearchableSelect resource="vehicle-types" label="Tipo de veículo" value={filters.vehicle_type_id ?? ''} onChange={r => change('vehicle_type_id', r?.id ?? '')} />
      <Field label="Capacidade mínima (t)" type="number" min="0.001" step="0.001" value={filters.capacity_min ?? ''} onChange={e => change('capacity_min', e.target.value)} />
      <Field label="Estado (UF)" maxLength={2} value={filters.state ?? ''} onChange={e => change('state', e.target.value.toUpperCase())} />
      <Field label="Disponibilidade registrada" type="date" value={filters.available_on ?? ''} onChange={e => change('available_on', e.target.value)} />
    </div><div className="quote-actions"><Button variant="outline" onClick={() => { setFilters({}); setApplied({}); setOriginMunicipality(undefined); setDestinationMunicipality(undefined); setPage(1) }}>Limpar</Button><Button type="submit" disabled={!company || !branch}>Buscar transportadoras</Button></div></form>
    <section className="quote-panel"><Field label="Bid para convite"><select value={bid} onChange={e => setBid(e.target.value)}><option value="">Selecione um Bid da operação</option>{bids.map(b => <option key={b.id} value={b.id}>{b.code} • {b.route}</option>)}</select></Field><p className="quote-caption">Somente Bids em preparação ou recebendo propostas. Ordenação por contratos e propostas anteriores; capacidade histórica precisa ser reconfirmada.</p></section>
    {success && <p role="status">{success}</p>}
    <section className="quote-panel"><strong>{data.data?.total ?? 0}</strong> transportadoras encontradas <span className="quote-caption"> • histórico e cadastro disponíveis para o contexto selecionado</span><div className="quote-actions"><Button disabled={!bid || !selected.length} onClick={() => setInviting(selected)}>Convidar selecionadas ({selected.length})</Button></div></section>
    {data.data?.summary && <div className="intel-kpis"><div className="intel-metric-card"><span>Com histórico da filial</span><strong>{data.data.summary.with_history}</strong><small>Propostas registradas</small></div><div className="intel-metric-card"><span>Com cobertura cadastrada</span><strong>{data.data.summary.with_coverage}</strong><small>Estados declarados</small></div><div className="intel-metric-card"><span>Com capacidade declarada</span><strong>{data.data.summary.with_declared_capacity}</strong><small>Sem garantia de disponibilidade</small></div><div className="intel-metric-card"><span>Homologação</span><strong>Não informada</strong><small>Sem classificação disponível</small></div></div>}
    {selected.length > 0 && <section className="quote-panel"><h2>Comparativo das selecionadas</h2><p className="quote-caption">Cobertura e capacidade são declarações; o histórico pertence à filial selecionada.</p><div className="quote-table-wrap"><table className="quote-table"><thead><tr><th>Transportadora</th><th>Cobertura cadastrada</th><th>Capacidade declarada</th><th>Propostas</th><th>Contratos</th></tr></thead><tbody>{selected.map(item => <tr key={item.carrier_company_id}><td>{item.carrier_name}</td><td>{item.coverage_states?.join(', ') || 'Não informada'}</td><td>{item.declared_capacity ? `${quantity(item.declared_capacity)} t` : 'Não informada'}</td><td>{item.proposal_count}</td><td>{item.contract_count}</td></tr>)}</tbody></table></div></section>}
    {data.loading || data.error || !data.data?.items.length ? <State loading={data.loading} error={data.error} retry={data.reload}>Nenhuma transportadora encontrada no histórico autorizado.</State> : <div className="quote-table-wrap"><table className="quote-table"><thead><tr><th>Selecionar</th><th>Transportadora</th><th>Rotas relacionadas</th><th>Propostas</th><th>Contratos</th><th>Capacidade</th><th>Ação</th></tr></thead><tbody>{data.data.items.map(row => <tr key={row.carrier_company_id}><td><input type="checkbox" aria-label={`Selecionar ${row.carrier_name}`} checked={selected.some(item => item.carrier_company_id === row.carrier_company_id)} onChange={event => setSelected(current => event.target.checked ? [...current, row] : current.filter(item => item.carrier_company_id !== row.carrier_company_id))} /></td><td><strong>{row.carrier_name}</strong><p className="quote-caption">{row.explanation}</p><p className="quote-caption">Cobertura: {row.coverage_states?.join(", ") || "Não informada"}</p></td><td>{row.routes.slice(0, 3).join('; ')}</td><td>{row.proposal_count}</td><td>{row.contract_count}</td><td>{row.declared_capacity && <p>Declarada: {quantity(row.declared_capacity)} t</p>}<small>Histórica: </small>{row.historical_capacity ? `${quantity(row.historical_capacity)} t` : "Não informada"}</td><td><Button disabled={!bid} onClick={() => setInviting([row])}>Convidar para Bid</Button></td></tr>)}</tbody></table><div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page} • {data.data.total} transportadoras</span><Button variant="outline" disabled={page * 20 >= data.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></div>}
    {inviting.length > 0 && <ActionReviewDialog title="Confirmar convites" confirmLabel="Registrar convites" onClose={() => setInviting([])} onConfirm={async () => {
      const outcomes: string[] = []
      for (const carrier of inviting) {
        try {
          const response = await request<{ created: boolean }>(`/bids/${bid}/invitations`, { carrier_company_id: carrier.carrier_company_id })
          outcomes.push(`${carrier.carrier_name}: ${response.created ? 'convite registrado' : 'convite ja existente'}`)
        } catch (cause) { outcomes.push(`${carrier.carrier_name}: ${errorMessage(cause)}`) }
      }
      setSuccess(outcomes.join(' | ')); setSelected([]); setInviting([]); data.reload()
    }}><p>Bid: {bids.find(item => item.id === bid)?.code ?? bid}</p><p>{inviting.length} transportadora(s): {inviting.map(item => item.carrier_name).join(', ')}.</p><p>O acesso depende da publicacao do Bid. A disponibilidade deve ser confirmada na cotacao.</p></ActionReviewDialog>}
    {reviewOperation && <ActionReviewDialog title="Substituir filtros?" confirmLabel="Carregar operação" onClose={() => setReviewOperation(false)} onConfirm={async () => loadOperation()}><p>Os filtros preenchidos serão substituídos pelos dados disponíveis da operação selecionada.</p></ActionReviewDialog>}
  </section>
}
