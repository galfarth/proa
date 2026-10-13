import { InvoiceCorrection } from './InvoiceCorrection'
import { InvoiceAuditAction } from '../audits/InvoiceAuditAction'
import { useState } from 'react'
import { Link, useParams, useLocation } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { request, useResource } from '../quotation/api'
import { Back, Heading, State } from '../quotation/ui'
import { dateLabel, money, quantity } from '../quotation/format'
import { type Invoice, invoiceStatuses } from './types'
import '../quotation/quotation.css'
import '../master-data/master-data.css'
import './invoices.css'
export function InvoiceDetail({ carrier = false }: { carrier?: boolean }) {
  const base = carrier ? "/carrier" : "/app"
  const { id } = useParams(); const resource = useResource<Invoice>(`/invoices/${id}`)
  const location = useLocation()
  const [action, setAction] = useState(carrier && location.state?.review ? 'SUBMITTED' : '')
  if (resource.loading || resource.error || !resource.data) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  const r = resource.data
  async function confirm() { await request(`/invoices/${id}/status`, { status: action }); setAction(''); resource.reload() }

  return <section className="quote-page quote-detail invoice-detail"><Heading title={r.invoice_number} subtitle={`${carrier ? r.company_name : r.carrier_name} • Emissão ${dateLabel(r.issue_date)} • Vencimento ${dateLabel(r.due_date)}`}><Back to={`${base}/invoices`} />{carrier && r.status === 'DRAFT' && <><Link className="button button--outline" to={`${base}/invoices/${id}/edit`}>Editar rascunho</Link>{!r.submitted_at && <Button variant="outline" onClick={() => setAction('CANCELLED')}>Cancelar cobrança</Button>}<Button onClick={() => setAction('SUBMITTED')}>Revisar e enviar</Button></>}</Heading>{r.status === 'DRAFT' && location.state?.success && <p role="status">{String(location.state.success)}</p>}<p><span className={`quote-badge quote-badge--${r.status.toLowerCase()}`}>{r.status === 'DRAFT' && r.submitted_at ? 'Em correção' : invoiceStatuses[r.status]}</span></p><div className="quote-panel"><dl className="quote-facts">{[['Valor total', money(r.total_value)], ['Soma dos CT-es', money(r.ctes_total)], ['Diferença documental', money(r.difference)]].map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>{Number(r.difference) !== 0 && <p className="quote-error">O total declarado difere da soma dos documentos.</p>}</div><div className="quote-details-bottom"><section className="quote-panel"><h2>CT-es da fatura</h2><p className="quote-caption">Uma fatura pode agrupar vários documentos de transporte.</p><div className="quote-table-wrap"><table className="quote-table"><thead><tr><th>CT-e</th><th>Volume</th><th>Faturado</th><th>Contrato</th></tr></thead><tbody>{r.ctes.map(c => <tr key={c.id}><td><Link className="quote-link" to={`${base}/${carrier ? "documents" : "ctes"}/${c.id}`}>{c.number}</Link></td><td>{quantity(c.volume)} {c.unit}</td><td>{money(c.freight_value)}</td><td><Link className="quote-link" to={`${base}/contracts/${c.contract_id}`}>{c.contract_number}</Link></td></tr>)}</tbody></table></div></section><section className="quote-panel"><h2>Pré-auditoria</h2><p>{r.cte_count} CT-e(s) vinculado(s).</p><p>{Number(r.difference) === 0 ? 'Soma documental confere.' : 'Divergência no total documental.'}</p><p className="quote-caption">A auditoria detalhada confronta os valores com as condições contratadas.</p>{!carrier && <div className="invoice-audit-actions"><InvoiceAuditAction invoiceId={r.id} invoiceNumber={r.invoice_number} total={r.total_value} status={r.status} /></div>}</section></div><InvoiceCorrection key={`${r.id}-${r.status}`} id={r.id} status={r.status} carrier={carrier} reload={resource.reload} />{action && <ActionReviewDialog title={action === 'CANCELLED' ? 'Cancelar cobrança?' : 'Enviar cobrança?'} confirmLabel={action === 'CANCELLED' ? 'Cancelar cobrança' : 'Enviar cobrança'} destructive={action === 'CANCELLED'} onClose={() => setAction('')} onConfirm={confirm}><dl className="quote-facts">{[['Fatura', r.invoice_number], ['Embarcador', r.company_name], ['CT-es', String(r.cte_count)], ['Valor total', money(r.total_value)], ['Vencimento', dateLabel(r.due_date)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p>{action === 'CANCELLED' ? 'O rascunho será cancelado e os CT-es liberados para nova cobrança. O histórico da composição será preservado.' : 'Após o envio, a composição da cobrança não poderá ser alterada enquanto estiver em auditoria.'}</p></ActionReviewDialog>}</section>
}
