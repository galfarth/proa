import { SortableHead } from '../../components/ui/SortableHead'
import { ActiveFilters } from '../../components/ui/ActiveFilters'
import filtersIcon from '../../assets/dashboard/filters.svg'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { useResource } from '../quotation/api'
import { Heading, Field, State } from '../quotation/ui'
import { dateLabel, quantity } from '../quotation/format'
import type { Page } from '../quotation/types'
import { useOrganization } from '../organization/useOrganization'
import { ContractFilters } from './ContractFilters'
import { contractStatuses, type Contract } from './types'
import '../quotation/quotation.css'
export function ContractList({ carrier = false }: { carrier?: boolean }) {
  const org = useOrganization()
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('')
  const [drawer, setDrawer] = useState(false)
  const params = new URLSearchParams({ ...filters, q, page: String(page), ...(sort ? { sort } : {}), ...(org.activeBranch ? { branch_id: org.activeBranch.id } : {}), ...(!carrier && org.activeCompany ? { company_id: org.activeCompany.id } : {}) })
  const resource = useResource<Page<Contract>>(`/contracts?${params}`)
  const base = carrier ? '/carrier/contracts' : '/app/contracts'
  return <section className="quote-page contract-page"><Heading title="Contratos" subtitle="Acompanhe vigência, volume realizado, saldo e documentos vinculados." /><div className="quote-toolbar"><Field label="Buscar" placeholder="Contrato ou empresa" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} /><Button variant="outline" onClick={() => setDrawer(true)}><img src={filtersIcon} alt="" />Filtros</Button></div><div className="quote-tabs">{[['', 'Todos'], ...Object.entries(contractStatuses)].map(([s, label]) => <button key={s} className={(filters.status || '') === s ? 'active' : ''} onClick={() => { setFilters(f => ({ ...f, status: s })); setPage(1) }}>{label}</button>)}</div><ActiveFilters filters={filters} onChange={value => { setFilters(value); setPage(1) }} /><div className="quote-table-wrap">{resource.loading || resource.error ? <State loading={resource.loading} error={resource.error} retry={resource.reload} /> : resource.data?.items.length ? <><table className="quote-table"><SortableHead columns={[['code', 'Contrato'], ['company', carrier ? 'Embarcador' : 'Transportadora'], ['route', 'Rota / produto'], ['volume', 'Volume'], ['balance', 'Saldo'], ['validity', 'Vigência'], ['status', 'Status']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{resource.data.items.map(c => <tr key={c.id}><td><Link className="quote-link" to={`${base}/${c.id}`}>{c.contract_number}</Link></td><td>{carrier ? c.company_name : c.carrier_name}</td><td><strong>{c.origin} → {c.destination}</strong><small>{c.product}</small></td><td>{quantity(c.contracted_volume)} {c.unit}</td><td>{quantity(c.remaining_volume)} {c.unit}</td><td>{dateLabel(c.valid_from)} — {dateLabel(c.valid_until)}</td><td><span className={`quote-badge quote-badge--${c.status.toLowerCase()}`}>{contractStatuses[c.status]}</span></td></tr>)}</tbody></table><footer className="quote-pagination">{resource.data.total} contrato(s)<div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page * resource.data.page_size >= resource.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></footer></> : <State>Nenhum contrato encontrado. Prepare a contratação a partir de uma proposta selecionada.</State>}</div>{drawer && <ContractFilters carrier={carrier} value={filters} close={() => setDrawer(false)} apply={v => { setFilters(v); setPage(1) }} />}</section>
}
