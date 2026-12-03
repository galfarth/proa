import { SortableHead } from '../../components/ui/SortableHead'
import { useSortedRows } from '../../hooks/useSortedRows'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import { UFS } from '../../utils/uf'
import { getCatalogRecord } from '../master-data/api'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { useDebouncedValue } from '../master-data/useDebouncedValue'
import { useOrganization } from '../organization/useOrganization'
import { errorMessage, request, useResource } from '../quotation/api'
import { quantity } from '../quotation/format'
import { Field, Heading, State } from '../quotation/ui'
import type { Demand, Page } from '../quotation/types'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { MunicipalitySelect, type Municipality } from './MunicipalitySelect'
import { ProspectResults } from './prospecting/ProspectResults'
import type { Prospect, ProspectPage } from './prospecting/types'
import '../quotation/quotation.css'
import './intelligence.css'
import './prospecting/prospecting.css'

type Filters = Record<string, string>
type Review = { bidId: string; bidCode: string; carriers: Prospect[] }
type Outcome = { id: string; name: string; message: string; ok: boolean }
const initialFilters = { include_unconfirmed: 'true' }
const clean = (value: Filters) => Object.fromEntries(Object.entries(value).filter(([, item]) => item.trim()).sort(([a], [b]) => a.localeCompare(b)))
const eligibleBids = (operation: Demand) => operation.bids.filter(bid => bid.status === 'DRAFT' || bid.status === 'OPEN' && new Date(bid.deadline).getTime() > Date.now())
function labelUf(label: string) { const uf = label.split('/').at(-1)?.trim().toUpperCase() ?? ''; return UFS.includes(uf as typeof UFS[number]) ? uf : '' }

export function ProspectingPage() {
  const org = useOrganization()
  if (org.loading) return <Loading title="Carregando contexto da prospecção" />
  if (org.error) return <State error={org.error} retry={org.reload} />
  return <ProspectingForm key={org.scopeKey} company={org.activeCompany?.id} branch={org.activeBranch?.id} branchName={org.activeBranch?.name} />
}
function ProspectingForm({ company, branch, branchName }: { company?: string; branch?: string; branchName?: string }) {
  const [filters, setFilters] = useState<Filters>(initialFilters), [applied, setApplied] = useState<Filters>(initialFilters)
  const [page, setPage] = useState(1), [sort, setSort] = useState(''), [bid, setBid] = useState('')
  const [selected, setSelected] = useState<Prospect[]>([]), [review, setReview] = useState<Review>()
  const [outcomes, setOutcomes] = useState<Outcome[]>([]), [invited, setInvited] = useState<string[]>([])
  const [operation, setOperation] = useState<Demand>(), [operationSearch, setOperationSearch] = useState('')
  const [operationBusy, setOperationBusy] = useState(false), [operationError, setOperationError] = useState('')
  const [originMunicipality, setOriginMunicipality] = useState<Municipality>(), [destinationMunicipality, setDestinationMunicipality] = useState<Municipality>()
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const term = useDebouncedValue(operationSearch, 250)
  const scope = new URLSearchParams({ company_id: company ?? '', branch_id: branch ?? '' })
  const data = useResource<ProspectPage>(company && branch ? `/prospecting?${scope}&${new URLSearchParams(applied)}&page=${page}${sort ? `&sort=${sort}` : ''}` : null)
  const demands = useResource<Page<Demand>>(company && branch ? `/demands?${scope}&page_size=100&q=${encodeURIComponent(term.trim())}` : null)
  const options = [...(demands.data?.items ?? [])]
  if (operation && !options.some(item => item.id === operation.id)) options.unshift(operation)
  const bids = (operation ? [operation] : demands.data?.items ?? []).flatMap(item => eligibleBids(item).map(value => ({ ...value, route: `${item.origin} → ${item.destination}` })))
  const target = bids.find(item => item.id === bid)
  const dirty = JSON.stringify(clean(filters)) !== JSON.stringify(applied)
  const ready = !!company && !!branch && !data.loading && !data.error && !dirty && !operationBusy
  function change(values: Filters) {
    pending.current?.abort(); setOperationBusy(false)
    setFilters(current => ({ ...current, ...values })); setSelected([]); setOutcomes([])
  }
  function apply(value: Filters) { setApplied(clean(value)); setPage(1); setSelected([]); setOutcomes([]) }
  function clear() {
    pending.current?.abort(); setOperationBusy(false); setOperationError('')
    setFilters(initialFilters); apply(initialFilters); setOperation(undefined); setOriginMunicipality(undefined); setDestinationMunicipality(undefined)
    setBid(''); setInvited([])
  }
  async function loadOperation(id: string) {
    pending.current?.abort()
    if (!id) { clear(); return }
    const chosen = options.find(item => item.id === id)
    if (!chosen) return
    const controller = new AbortController(); pending.current = controller
    setOperation(chosen); setSelected([]); setOutcomes([]); setInvited([]); setBid(''); setOperationBusy(true); setOperationError('')
    setOriginMunicipality(undefined); setDestinationMunicipality(undefined)
    try {
      const location = async (locationId?: string | null) => locationId ? getCatalogRecord('locations', locationId, { company_id: company, branch_id: branch }, controller.signal) : undefined
      const [origin, destination] = await Promise.all([location(chosen.origin_location_id), location(chosen.destination_location_id)])
      if (controller.signal.aborted) return
      const next = {
        include_unconfirmed: 'true',
        origin: origin?.city || chosen.origin, destination: destination?.city || chosen.destination,
        origin_state: origin?.state || labelUf(chosen.origin), destination_state: destination?.state || labelUf(chosen.destination),
        product_id: chosen.product_id ?? '', vehicle_type_id: chosen.vehicle_type_id ?? '',
        capacity_min: chosen.minimum_vehicle_capacity_t ?? '', available_on: chosen.loading_date,
      }
      setFilters(next); apply(next)
      const eligible = eligibleBids(chosen); if (eligible.length === 1) setBid(eligible[0].id)
    } catch (cause) {
      if (!controller.signal.aborted) { setOperationError(`${errorMessage(cause)} Os dados da operação não foram aplicados.`); setOperation(undefined) }
    } finally { if (!controller.signal.aborted) setOperationBusy(false) }
  }
  function invite(carriers: Prospect[]) {
    if (ready && target) setReview({ bidId: target.id, bidCode: target.code, carriers: carriers.filter(item => item.can_invite !== false && !invited.includes(item.carrier_company_id)) })
  }
  const comparison = useSortedRows(selected, { carrier: row => row.carrier_name, coverage: row => row.coverage_states?.length, capacity: row => row.declared_capacity ? Number(row.declared_capacity) : null, history: row => row.proposal_count })
  return <section className="quote-page prospect-page">
    <Heading title="Prospecção de transportadoras" subtitle="Encontre potenciais parceiras, confira as evidências e registre convites para sua operação."><Link className="quote-link" to="/app/carriers">Consultar cadastros</Link></Heading>
    {!company || !branch ? <State>Selecione uma empresa e uma filial para iniciar a prospecção.</State> : <>
      <section className="quote-panel prospect-operation" aria-label="Contexto da prospecção">
        <header className="prospect-section-heading"><div><h2>1. Defina a operação</h2><p className="quote-caption">{branchName} • Use uma demanda para preencher os critérios ou faça uma busca livre.</p></div></header>
        <div className="prospect-operation-grid">
          <Field label="Buscar operação" value={operationSearch} maxLength={120} placeholder="Código, origem ou destino" onChange={event => setOperationSearch(event.target.value)} />
          <Field label="Carregar dados da operação"><select disabled={operationBusy} value={operation?.id ?? ''} onChange={event => void loadOperation(event.target.value)}><option value="">Sem demanda — busca livre</option>{options.map(item => <option key={item.id} value={item.id}>{item.code} • {item.origin} → {item.destination}</option>)}</select></Field>
          <Field label="Bid para convite"><select value={target?.id ?? ''} onChange={event => { setBid(event.target.value); setSelected([]); setInvited([]); setOutcomes([]) }}><option value="">Selecione um Bid</option>{bids.map(item => <option key={item.id} value={item.id}>{item.code} • {item.status === 'DRAFT' ? 'Em preparação' : 'Recebendo propostas'}</option>)}</select></Field>
        </div>
        {demands.loading && <p role="status" className="quote-caption">Consultando operações…</p>}
        {demands.error && <p role="alert">Não foi possível consultar as operações. <Button variant="outline" onClick={demands.reload}>Tentar novamente</Button></p>}
        {demands.data && demands.data.total > 100 && <p className="quote-caption">Exibindo até 100 operações. Refine a busca pelo código ou pela rota.</p>}
        {operationBusy && <Loading compact title="Preenchendo critérios da operação" />}
        {operationError && <p role="alert">{operationError}</p>}
        {operation && !operationBusy && <p className="prospect-operation-reference"><strong>{operation.code}</strong> • {operation.origin} → {operation.destination} • {operation.product} • {operation.loading_date}<br /><small>Capacidade mínima por veículo: {operation.minimum_vehicle_capacity_t ? `${quantity(operation.minimum_vehicle_capacity_t)} t` : 'não informada'}. O volume total da demanda não é usado como capacidade de um veículo.</small></p>}
        <p className="quote-caption">Convites só para Bids em preparação ou abertos. Ficam registrados no PROA, sem e-mail.</p>
      </section>
      <form className="quote-panel prospect-search" aria-label="Critérios da prospecção" onSubmit={event => { event.preventDefault(); apply(filters) }}>
        <header className="prospect-section-heading"><div><h2>2. Busque potenciais parceiras</h2><p className="quote-caption">Busque por nome ou pela região. Cobertura e capacidade são declaradas pela transportadora.</p></div></header>
        <div className="prospect-search-grid">
          <Field label="Buscar transportadora" value={filters.q ?? ''} maxLength={120} placeholder="Nome, CNPJ ou RNTRC" onChange={event => change({ q: event.target.value })} />
          <Field label="UF de origem"><select value={filters.origin_state ?? ''} onChange={event => { setOriginMunicipality(undefined); change({ origin: '', origin_state: event.target.value }) }}><option value="">Todas</option>{UFS.map(uf => <option key={uf}>{uf}</option>)}</select></Field>
          <Field label="UF de destino"><select value={filters.destination_state ?? ''} onChange={event => { setDestinationMunicipality(undefined); change({ destination: '', destination_state: event.target.value }) }}><option value="">Todas</option>{UFS.map(uf => <option key={uf}>{uf}</option>)}</select></Field>
        </div>
        <details className="prospect-advanced"><summary>Refinar por município, produto, veículo e capacidade</summary><div className="quote-grid">
          {filters.origin && !originMunicipality && <Field label="Origem carregada da operação" value={filters.origin} readOnly />}
          {filters.destination && !destinationMunicipality && <Field label="Destino carregado da operação" value={filters.destination} readOnly />}
          <MunicipalitySelect required={false} label="Município de origem" value={originMunicipality} onChange={value => { setOriginMunicipality(value ?? undefined); change({ origin: value?.city ?? '', origin_state: value?.state ?? '' }) }} />
          <MunicipalitySelect required={false} label="Município de destino" value={destinationMunicipality} onChange={value => { setDestinationMunicipality(value ?? undefined); change({ destination: value?.city ?? '', destination_state: value?.state ?? '' }) }} />
          <SearchableSelect resource="products" label="Produto" companyId={company} value={filters.product_id ?? ''} onChange={row => change({ product_id: row?.id ?? '' })} />
          <SearchableSelect resource="vehicle-types" label="Tipo de veículo" value={filters.vehicle_type_id ?? ''} onChange={row => change({ vehicle_type_id: row?.id ?? '' })} />
          <Field label="Capacidade mínima por veículo (t)" type="number" min="0.001" max="100000" step="0.001" value={filters.capacity_min ?? ''} onChange={event => change({ capacity_min: event.target.value })} />
          <Field label="Disponibilidade registrada" type="date" value={filters.available_on ?? ''} onChange={event => change({ available_on: event.target.value })} />
        </div><div className="prospect-advanced-checks"><label className="prospect-history-filter"><input type="checkbox" checked={filters.history_only === 'true'} onChange={event => change({ history_only: event.target.checked ? 'true' : '' })} /> Somente com histórico nesta filial</label><label className="prospect-history-filter"><input type="checkbox" checked={filters.include_unconfirmed === 'true'} onChange={event => change({ include_unconfirmed: event.target.checked ? 'true' : '' })} /> Incluir potenciais parceiras com capacidade ou disponibilidade ainda não confirmadas</label></div><p className="quote-caption">Município e produto contam como comprovados quando há histórico na filial; os demais aparecem como “a confirmar” no resultado.</p></details>
        
        <div className="prospect-search-actions"><div className="quote-actions"><Button variant="outline" onClick={clear}>Limpar</Button><Button type="submit" disabled={operationBusy}>Buscar transportadoras</Button></div></div>
        {dirty && <p role="status" className="prospect-dirty">Critérios alterados. Busque novamente para atualizar os resultados e habilitar os convites.</p>}
      </form>
      {outcomes.length > 0 && <ul className="prospect-outcomes">{outcomes.map(item => <li key={item.id} role={item.ok ? 'status' : 'alert'}><strong>{item.name}:</strong> {item.message}</li>)}</ul>}
      {!data.loading && !data.error && data.data && <p className="prospect-summary" aria-label="Resumo da busca"><strong>{data.data.total} transportadora(s)</strong>{[['com histórico na filial', data.data.summary?.with_history], ['com cobertura declarada', data.data.summary?.with_coverage], ['com capacidade declarada', data.data.summary?.with_declared_capacity]].map(([label, value]) => <span key={String(label)}>{value ?? '—'} {label}</span>)}</p>}
      <section className="quote-panel prospect-results" aria-label="Resultados da prospecção"><header className="prospect-section-heading"><div><h2>3. Confira e convide</h2><p className="quote-caption">Primeiro quem já tem contratos e propostas com a filial.</p></div><div className="quote-actions"><span>{selected.length} selecionada(s)</span><Button disabled={!ready || !target || !selected.length} onClick={() => invite(selected)}>Convidar selecionadas ({selected.length})</Button></div></header>
        {!target && <p className="prospect-hint">Escolha um Bid no contexto da operação para habilitar os convites.</p>}
        {target && <p className="prospect-hint">Destino dos convites: <strong>{target.code}</strong> • {target.route}</p>}
        {data.loading || data.error || !data.data?.items.length ? <State loading={data.loading} error={data.error} retry={data.reload}>Nenhuma transportadora atende aos critérios comprováveis. Amplie a região ou retire capacidade/data. Cobertura desconhecida não comprova atendimento à rota.</State> : <ProspectResults data={{ ...data.data, items: data.data.items.map(row => invited.includes(row.carrier_company_id) ? { ...row, can_invite: false, invitation_block_reason: 'Convite registrado neste Bid.' } : row) }} selected={selected} onSelect={(row, checked) => setSelected(current => checked ? [...current, row] : current.filter(item => item.carrier_company_id !== row.carrier_company_id))} page={page} onPage={setPage} sort={sort} onSort={value => { setSort(value); setPage(1) }} onInvite={invite} canInvite={ready && !!target} />}
      </section>
      {selected.length > 1 && <section className="quote-panel"><h2>Comparativo das selecionadas</h2><div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['carrier', 'Transportadora'], ['coverage', 'Cobertura declarada'], ['capacity', 'Capacidade declarada'], ['history', 'Histórico da filial']]} sort={comparison.sort} onSort={comparison.onSort} /><tbody>{comparison.rows.map(item => <tr key={item.carrier_company_id}><td>{item.carrier_name}</td><td>{item.coverage_states?.join(', ') || 'Não informada'}</td><td>{item.declared_capacity ? `${quantity(item.declared_capacity)} t` : 'Não informada'}</td><td>{item.proposal_count} propostas / {item.contract_count} contratos</td></tr>)}</tbody></table></div><Button variant="outline" onClick={() => setSelected([])}>Limpar seleção</Button></section>}
      {review && <ActionReviewDialog title="Confirmar convites" confirmLabel="Registrar convites" onClose={() => setReview(undefined)} onConfirm={async () => {
        const result: Outcome[] = []
        for (const carrier of review.carriers) {
          try {
            const response = await request<{ created: boolean }>(`/bids/${review.bidId}/invitations`, { carrier_company_id: carrier.carrier_company_id })
            result.push({ id: carrier.carrier_company_id, name: carrier.carrier_name, message: response.created ? 'Convite registrado.' : 'Convite já existente neste Bid.', ok: true })
          } catch (cause) { result.push({ id: carrier.carrier_company_id, name: carrier.carrier_name, message: errorMessage(cause), ok: false }) }
        }
        setOutcomes(result); setInvited(current => [...new Set([...current, ...result.filter(item => item.ok).map(item => item.id)])])
        setSelected(review.carriers.filter(item => result.some(outcome => outcome.id === item.carrier_company_id && !outcome.ok)))
        setReview(undefined)
      }}><p>Bid: <strong>{review.bidCode}</strong></p><p>{review.carriers.length} transportadora(s): {review.carriers.map(item => item.carrier_name).join(', ')}.</p><p>O acesso à oportunidade depende da publicação do Bid. O registro não envia mensagens externas; confirme atendimento, situação cadastral e capacidade na cotação.</p></ActionReviewDialog>}
    </>}
  </section>
}
