import { SortableHead } from '../../components/ui/SortableHead'
import { ActiveFilters } from '../../components/ui/ActiveFilters'
import { useState } from 'react'
import { Link } from 'react-router'
import filtersIcon from '../../assets/dashboard/filters.svg'
import { Button } from '../../components/ui/Button'
import { useOrganization } from '../organization/useOrganization'
import { useResource } from '../quotation/api'
import { Field, Heading, State } from '../quotation/ui'
import { dateLabel, money } from '../quotation/format'
import type { Page } from '../quotation/types'
import { type Invoice, invoiceStatuses, invoiceStatusLabel } from './types'
import { InvoiceFilters } from './InvoiceFilters'
import '../quotation/quotation.css'
import './invoices.css'
/** Amount to reconcile: documental gap first, then charged vs contract-defined freight. */
function invoiceGap(r: Invoice) { return Number(r.difference) || Number(r.divergence ?? 0) }

export function InvoiceList({ carrier = false }: { carrier?: boolean }) {
  const base = carrier ? "/carrier/invoices" : "/app/invoices"
  const org = useOrganization()
  const [q, setQ] = useState(''); const [filters, setFilters] = useState<Record<string, string>>({}); const [page, setPage] = useState(1); const [sort, setSort] = useState(''); const [drawer, setDrawer] = useState(false)
  const params = new URLSearchParams({ ...filters, q, page: String(page), ...(sort ? { sort } : {}), ...(org.activeBranch ? { branch_id: org.activeBranch.id } : {}), ...(org.activeCompany ? { company_id: org.activeCompany.id } : {}) })
  const resource = useResource<Page<Invoice>>(`/invoices?${params}`)
  return <section className="quote-page contract-page"><Heading title={carrier ? "Faturamento" : "Faturas"} subtitle={carrier ? "Gerencie suas cobranças de frete." : "Consulte cobranças recebidas e acompanhe a auditoria."}><>{carrier && <Link className="button button--primary" to={`${base}/new`}>+ Nova cobrança</Link>}</></Heading><div className="quote-toolbar"><Field label="Buscar" placeholder="Fatura ou transportadora" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} /><Button variant="outline" onClick={() => setDrawer(true)}><img src={filtersIcon} alt="" />Filtros</Button></div><div className="quote-tabs">{[['', 'Todas'], ...Object.entries(invoiceStatuses)].map(([s, label]) => <button key={s} className={(filters.status || '') === s ? 'active' : ''} onClick={() => { setFilters(f => ({ ...f, status: s })); setPage(1) }}>{label}</button>)}</div><ActiveFilters filters={filters} onChange={value => { setFilters(value); setPage(1) }} /><div className="quote-table-wrap">{resource.loading || resource.error ? <State loading={resource.loading} error={resource.error} retry={resource.reload} /> : !resource.data?.items.length ? <State>Nenhuma fatura encontrada.</State> : <><table className="quote-table"><SortableHead columns={[['code', 'Fatura'], ['company', carrier ? 'Embarcador / emissão' : 'Transportadora / emissão'], ['ctes', 'CT-es'], ['value', 'Total'], ['divergence', 'Divergência'], ['due', 'Vencimento'], ['status', 'Status']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{resource.data.items.map(r => <tr key={r.id} className={invoiceGap(r) || r.status === 'DIVERGENT' ? 'cte-divergent' : ''}><td><Link className="quote-link" to={`${base}/${r.id}`}>{r.invoice_number}</Link></td><td>{carrier ? r.company_name : r.carrier_name}<small>{dateLabel(r.issue_date)}</small></td><td>{r.cte_count}</td><td>{money(r.total_value)}</td><td className={invoiceGap(r) ? 'invoice-bad' : ''}>{invoiceGap(r) ? money(String(invoiceGap(r))) : '—'}</td><td>{dateLabel(r.due_date)}</td><td><span className={`quote-badge quote-badge--${r.status.toLowerCase()}`}>{invoiceStatusLabel(r)}</span></td></tr>)}</tbody></table><footer className="quote-pagination">{resource.data.total} fatura(s)<div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page * resource.data.page_size >= resource.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></footer></>}</div>{drawer && <InvoiceFilters value={filters} close={() => setDrawer(false)} apply={v => { setFilters(v); setPage(1) }} />}</section>
}
