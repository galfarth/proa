import { SortableHead } from '../../components/ui/SortableHead'
import { ActiveFilters } from '../../components/ui/ActiveFilters'
import { useState } from 'react'
import { Link } from 'react-router'
import filtersIcon from '../../assets/dashboard/filters.svg'
import dangerIcon from '../../assets/audits/kpi-danger.svg'
import { AppIcon } from '../../components/ui/AppIcon'
import { Button } from '../../components/ui/Button'
import { useOrganization } from '../organization/useOrganization'
import { useResource } from '../quotation/api'
import { dateLabel, money } from '../quotation/format'
import { Heading, State } from '../quotation/ui'
import { AuditFilters } from './AuditFilters'
import { type AuditPage, auditStatuses } from './types'
import '../quotation/quotation.css'
import './audits.css'

export function AuditList() {
  const org = useOrganization()
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('')
  const [drawer, setDrawer] = useState(false)
  const params = new URLSearchParams({ ...filters, page: String(page), ...(sort ? { sort } : {}), ...(org.activeCompany ? { company_id: org.activeCompany.id } : {}), ...(org.activeBranch ? { branch_id: org.activeBranch.id } : {}) })
  const resource = useResource<AuditPage>(`/audits?${params}`)
  const data = resource.data
  return <section className="quote-page audit-page">
    <Heading title="Auditorias" subtitle="Valide cobranças, explique divergências e registre decisões financeiras."><Button variant="outline" onClick={() => setDrawer(true)}><img src={filtersIcon} width="18" height="18" alt="" />Filtros{Object.keys(filters).length ? ` ${Object.keys(filters).length}` : ''}</Button></Heading><ActiveFilters filters={filters} onChange={value => { setFilters(value); setPage(1) }} />
    {resource.loading || resource.error ? <State loading={resource.loading} error={resource.error} retry={resource.reload} /> : data && <>
      <div className="audit-metrics">
        <article className="audit-metric audit-metric--info"><h2>Em análise<AppIcon name="kpi-info" /></h2><strong>{data.summary.under_review}</strong><p>Conforme os filtros aplicados</p></article>
        <article className="audit-metric audit-metric--danger"><h2>Risco financeiro<img src={dangerIcon} width="24" height="24" alt="" /></h2><strong>{money(data.summary.financial_impact)}</strong><p>{data.summary.divergent} com divergência • {data.summary.unknown_impact} sem cálculo</p></article>
        <article className="audit-metric audit-metric--success"><h2>Aprovadas no mês<AppIcon name="kpi-success" /></h2><strong>{data.summary.approved_month}</strong><p>Conforme os filtros aplicados</p></article>
        <article className="audit-metric audit-metric--sla"><h2>Auditorias no período</h2><strong>{data.total}</strong><p>Análise mais recente de cada fatura filtrada</p></article>
      </div>
      <div className="quote-table-wrap audit-table">{!data.items.length ? <State>{Object.keys(filters).length ? 'Nenhuma auditoria corresponde aos filtros.' : 'Nenhuma auditoria iniciada. Abra uma fatura enviada para iniciar a análise.'}</State> : <>
        <table className="quote-table"><SortableHead columns={[['code', 'Auditoria / fatura'], ['carrier', 'Transportadora'], ['value', 'Valor faturado'], ['difference', 'Divergência'], ['responsible', 'Responsável'], ['created', 'Iniciada em'], ['status', 'Status']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{data.items.map(row => <tr key={row.id} className={row.status === 'DIVERGENT' ? 'audit-row--danger' : row.status === 'UNDER_REVIEW' ? 'audit-row--info' : ''}>
          <td><Link className="quote-link" to={`/app/audits/${row.id}`}>{row.code}</Link><small>{row.invoice_number}</small></td><td>{row.carrier_name}</td><td>{money(row.charged_value)}</td><td>{row.difference === null ? 'Não calculável' : money(row.difference)}</td><td>{row.responsible_name}</td><td>{dateLabel(row.created_at)}</td><td><span className={`quote-badge audit-status--${row.status.toLowerCase()}`}>{auditStatuses[row.status]}</span></td>
        </tr>)}</tbody></table>
        <footer className="quote-pagination">{data.total} auditoria(s) • análise mais recente por fatura<div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page * data.page_size >= data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></footer>
      </>}</div>
    </>}
    {drawer && <AuditFilters value={filters} close={() => setDrawer(false)} apply={value => { setFilters(value); setPage(1) }} />}
  </section>
}
