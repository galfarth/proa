import { InvoiceCorrection } from './InvoiceCorrection'
import { InvoiceAuditAction } from '../audits/InvoiceAuditAction'
import { useState } from 'react'
import { Link, useParams, useLocation } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { request, useResource } from '../quotation/api'
import { Back, Heading, State } from '../quotation/ui'
import { dateLabel, money } from '../quotation/format'
import { AuditFindings, InvoiceCtes, InvoiceKpis, PreAudit } from './InvoiceSummary'
import { type Invoice, invoiceStatusLabel } from './types'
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

  return <section className="quote-page quote-detail invoice-detail"><Heading title={r.invoice_number} subtitle={`${carrier ? r.company_name : r.carrier_name} • Emissão ${dateLabel(r.issue_date)} • Vencimento ${dateLabel(r.due_date)}`}><Back to={`${base}/invoices`} />{carrier && r.status === 'DRAFT' && <><Link className="button button--outline" to={`${base}/invoices/${id}/edit`}>Editar rascunho</Link>{!r.submitted_at && <Button variant="outline" onClick={() => setAction('CANCELLED')}>Cancelar cobrança</Button>}<Button onClick={() => setAction('SUBMITTED')}>Revisar e enviar</Button></>}</Heading>{r.status === 'DRAFT' && location.state?.success && <p role="status">{String(location.state.success)}</p>}<p><span className={`quote-badge quote-badge--${r.status.toLowerCase()}`}>{invoiceStatusLabel(r)}</span></p><InvoiceKpis invoice={r} /><div className="quote-details-bottom"><InvoiceCtes invoice={r} base={base} carrier={carrier} /><section className="quote-panel invoice-preaudit"><h2>Pré-auditoria</h2><PreAudit invoice={r} /><AuditFindings invoice={r} carrier={carrier} />{!carrier && <div className="invoice-audit-actions"><InvoiceAuditAction invoiceId={r.id} invoiceNumber={r.invoice_number} total={r.total_value} status={r.status} /></div>}</section></div><InvoiceCorrection key={`${r.id}-${r.status}`} id={r.id} status={r.status} carrier={carrier} reload={resource.reload} />{action && <ActionReviewDialog title={action === 'CANCELLED' ? 'Cancelar cobrança?' : 'Enviar cobrança?'} confirmLabel={action === 'CANCELLED' ? 'Cancelar cobrança' : 'Enviar cobrança'} destructive={action === 'CANCELLED'} onClose={() => setAction('')} onConfirm={confirm}><dl className="quote-facts">{[['Fatura', r.invoice_number], ['Embarcador', r.company_name], ['CT-es', String(r.cte_count)], ['Valor total', money(r.total_value)], ['Vencimento', dateLabel(r.due_date)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p>{action === 'CANCELLED' ? 'O rascunho será cancelado e os CT-es liberados para nova cobrança. O histórico da composição será preservado.' : 'Após o envio, a composição da cobrança não poderá ser alterada enquanto estiver em auditoria.'}</p></ActionReviewDialog>}</section>
}
