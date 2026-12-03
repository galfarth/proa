import { SortableHead } from '../../components/ui/SortableHead'
import { ActiveFilters } from '../../components/ui/ActiveFilters'
import { CteImportPanel } from './CteImportPanel'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import filtersIcon from '../../assets/dashboard/filters.svg'
import { Button } from '../../components/ui/Button'
import { useOrganization } from '../organization/useOrganization'
import { useResource } from '../quotation/api'
import { Field, Heading, State } from '../quotation/ui'
import { dateLabel, money, quantity } from '../quotation/format'
import type { Page } from '../quotation/types'
import { type Cte, validationLabels } from './types'
import '../quotation/quotation.css'
export function CteList({ carrier = false }: { carrier?: boolean }) {
  const org = useOrganization()
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('')
  const [drawer, setDrawer] = useState(false)
  const params = new URLSearchParams({ ...filters, q, page: String(page), ...(sort ? { sort } : {}), ...(org.activeBranch ? { branch_id: org.activeBranch.id } : {}), ...(!carrier && org.activeCompany ? { company_id: org.activeCompany.id } : {}) })
  const resource = useResource<Page<Cte>>(`/ctes?${params}`)
  const base = carrier ? '/carrier/documents' : '/app/ctes'
  return <section className="quote-page contract-page"><Heading title={carrier ? 'Documentos' : 'CT-es'} subtitle="Acompanhe os documentos de transporte e sua conferência."></Heading>{carrier && org.activeCompany && org.activeBranch && <CteImportPanel key={org.scopeKey} onImported={resource.reload} />}<div className="quote-toolbar"><Field label="Buscar" placeholder="Número, chave de acesso ou contrato" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} /><Button variant="outline" onClick={() => setDrawer(true)}><img src={filtersIcon} alt="" />Filtros</Button></div><ActiveFilters filters={filters} onChange={value => { setFilters(value); setPage(1) }} /><div className="quote-table-wrap">{resource.loading || resource.error ? <State loading={resource.loading} error={resource.error} retry={resource.reload} /> : !resource.data?.items.length ? <State>Nenhum documento encontrado.</State> : <><table className="quote-table"><SortableHead columns={[['code', 'CT-e'], ['company', carrier ? 'Embarcador' : 'Transportadora'], ['contract', 'Contrato'], ['volume', 'Volume'], ['value', 'Valor'], ['status', 'Conferência']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{resource.data.items.map(c => <tr key={c.id} className={c.has_divergence ? 'cte-divergent' : ''}><td><Link className="quote-link" to={`${base}/${c.id}`}>CT-e {c.number}</Link><small>{dateLabel(c.issue_date)}{c.document_source === 'PROA_GENERATED' && ' · Gerado pelo PROA'}</small></td><td>{carrier ? c.company_name : c.carrier_name}</td><td><Link className="quote-link" to={`${carrier ? '/carrier' : '/app'}/contracts/${c.contract_id}`}>{c.contract_number}</Link></td><td>{quantity(c.volume)} {c.unit}</td><td>{money(c.freight_value)}</td><td><span className={`quote-badge quote-badge--${c.validation_status.toLowerCase()}`}>{validationLabels[c.validation_status]}</span></td></tr>)}</tbody></table><footer className="quote-pagination">{resource.data.total} documento(s)<div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page * resource.data.page_size >= resource.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></footer></>}</div>{drawer && <CteFilters value={filters} close={() => setDrawer(false)} apply={v => { setFilters(v); setPage(1) }} />}</section>
}
function CteFilters({ value, close, apply }: { value: Record<string, string>; close: () => void; apply: (v: Record<string, string>) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value)
  useEffect(() => { ref.current?.showModal() }, [])
  const set = (key: string, value: string) => setDraft(d => ({ ...d, [key]: value }))
  return <dialog ref={ref} className="quote-drawer" aria-label="Filtros de CT-es" onCancel={close}><form onSubmit={e => { e.preventDefault(); apply(Object.fromEntries(Object.entries(draft).filter(([, v]) => v))); close() }}><header className="quote-drawer__heading"><h2>Filtros — CT-es</h2><button type="button" aria-label="Fechar filtros" onClick={close}>×</button></header><div className="quote-drawer__body"><Field label="Emissão — início" type="date" value={draft.date_from || ''} onChange={e => set('date_from', e.target.value)} /><Field label="Emissão — fim" type="date" value={draft.date_to || ''} onChange={e => set('date_to', e.target.value)} /><Field label="Conferência"><select aria-label="Conferência" value={draft.validation_status || ''} onChange={e => set('validation_status', e.target.value)}><option value="">Todas</option>{Object.entries(validationLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field><Field label="Divergência"><select aria-label="Divergência" value={draft.has_divergence || ''} onChange={e => set('has_divergence', e.target.value)}><option value="">Todas</option><option value="true">Com divergência</option><option value="false">Sem divergência</option></select></Field></div><footer className="quote-actions"><Button variant="outline" onClick={() => setDraft({})}>Limpar</Button><Button type="submit">Aplicar filtros</Button></footer></form></dialog>
}
