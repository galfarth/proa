import { CreateIssue } from '../issues/CreateIssue'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { request, useResource } from '../quotation/api'
import { money, dateLabel } from '../quotation/format'
import { Back, Heading, State } from '../quotation/ui'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { type Audit, auditRules, auditStatuses } from './types'
import '../quotation/quotation.css'
import './audits.css'

export function AuditDetail() {
  const { id } = useParams()
  const resource = useResource<Audit>(`/audits/${id}`)
  const [review, setReview] = useState(false)
  if (resource.loading || resource.error || !resource.data) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  const row = resource.data
  async function approve() { await request(`/audits/${id}/approve`, {}); setReview(false); resource.reload() }
  return <section className="quote-page audit-page">
    <Heading title={row.code} subtitle={`${row.invoice_number} • ${row.carrier_name} • responsável ${row.responsible_name}`}><Back to="/app/audits" /></Heading>
    <p><span className={`quote-badge audit-status--${row.status.toLowerCase()}`}>{auditStatuses[row.status]}</span></p>
    {!row.is_latest && <p className="quote-info">Esta é uma análise anterior. Consulte a análise mais recente na fatura.</p>}
    <section className="quote-panel audit-summary"><dl className="quote-facts">{[['Faturado', money(row.charged_value)], ['Esperado', row.expected_value === null ? 'Não calculável' : money(row.expected_value)], ['Impacto divergente', row.difference === null ? 'Não calculável' : money(row.difference)], ['CT-es analisados', String(row.cte_count)], ['Conformes', String(row.cte_count - new Set(row.items.filter(i => i.blocking && i.cte_id).map(i => i.cte_id)).size)], ['Divergentes', String(new Set(row.items.filter(i => i.blocking && i.cte_id).map(i => i.cte_id)).size)], ['Bloqueios', String(row.divergence_count)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
    <div className="audit-detail-grid">
      <section className="quote-panel" id="divergencias"><h2>Regras e evidências</h2><p className="quote-caption">Cada validação mostra o resultado e a origem da evidência.</p>
        <ul className="audit-checks">{[...row.items].sort((a,b) => Number(b.blocking)-Number(a.blocking)).map(item => <li key={item.id} className={item.passed ? 'audit-check--passed' : 'audit-check--blocked'}>
          <span aria-label={item.passed ? 'Confere' : 'Divergência impeditiva'}>{item.passed ? '✓' : '!'}</span><div><h3>{item.title ?? auditRules[item.rule] ?? item.rule}</h3>{(!item.blocking || !item.expected_data) && <p>{item.description}</p>}{item.blocking && item.expected_data && <><dl className="quote-facts"><div><dt>CT-e</dt><dd>{item.cte_number ?? 'Todos os documentos da fatura'}</dd></div><div><dt>Esperado</dt><dd>{['VALUE','DOCUMENT_SUM'].includes(item.rule) ? money(item.expected_value) : item.expected_data}</dd></div><div><dt>Encontrado</dt><dd>{['VALUE','DOCUMENT_SUM'].includes(item.rule) ? money(item.actual_value) : item.actual_data}</dd></div><div><dt>Impacto</dt><dd>{item.difference ? money(item.difference) : item.impact}</dd></div><div><dt>Responsável sugerido</dt><dd>{item.suggested_responsible_party === 'SHIPPER' ? 'Embarcador' : item.suggested_responsible_party === 'CARRIER' ? 'Transportadora' : 'A definir após verificar a origem do problema'}</dd></div></dl>{item.rule === 'VALUE' && <p>{item.calculation_basis}</p>}<h4>Como tratar</h4><p>{item.resolution_guidance}</p>{row.is_latest && <CreateIssue item={item} />}{item.contract_id && <Link className="quote-link" to={`/app/contracts/${item.contract_id}`}>Consultar contrato</Link>}</>}{item.cte_id && <Link to={`/app/ctes/${item.cte_id}`} className="quote-link">Consultar CT-e</Link>}{!item.expected_data && (item.expected_value !== null || item.actual_value !== null) && <p>Esperado: {item.expected_value === null ? 'Não calculável' : money(item.expected_value)} • Faturado: {item.actual_value === null ? 'Não informado' : money(item.actual_value)}</p>}</div>
        </li>)}</ul>
        <Link className="quote-link" to={`/app/invoices/${row.invoice_id}`}>Rastreabilidade: {row.invoice_number} → {row.code}</Link>
      </section>
      <aside className="quote-panel audit-decision"><h2>Decisão</h2><div className={row.divergence_count ? 'audit-decision-alert' : 'audit-decision-ok'}><h3>{row.divergence_count ? 'DIVERGÊNCIA FINANCEIRA / DOCUMENTAL' : 'CONFERÊNCIA CONCLUÍDA'}</h3><strong>{row.difference === null ? 'Não calculável' : money(row.difference)}</strong><p>{row.divergence_count} divergência(s) impeditiva(s)</p></div>
        <p>{row.divergence_count ? 'A aprovação está bloqueada até a resolução das divergências. Valores sem base contratual definida não são estimados automaticamente.' : row.status === 'APPROVED' ? 'Fatura aprovada para pagamento. Nenhum pagamento foi realizado pelo PROA.' : 'Revise as evidências antes de aprovar a fatura para pagamento.'}</p>
        {row.divergence_count > 0 && <div><h3>Aprovação bloqueada</h3><p>Existem {row.divergence_count} divergências que precisam ser tratadas antes desta fatura poder seguir para pagamento.</p><a className="quote-link" href="#divergencias">Ver divergências</a></div>}
        <Button disabled={!row.can_approve} onClick={() => setReview(true)}>Aprovar para pagamento</Button>
        <p className="quote-caption">Análise em {dateLabel(row.created_at)}{row.approved_at ? ` • Aprovada em ${dateLabel(row.approved_at)}` : ''}</p>
        <Link className="quote-link" to={`/app/invoices/${row.invoice_id}`}>Abrir fatura e histórico</Link>
      </aside>
    </div>
    {review && <ActionReviewDialog title="Aprovar fatura para pagamento?" confirmLabel="Confirmar aprovação" onClose={() => setReview(false)} onConfirm={approve}><p>{row.invoice_number} • {money(row.charged_value)}</p><p>A decisão ficará registrada com seu usuário. As evidências serão verificadas novamente antes de aprovar. Esta ação não executa pagamento.</p></ActionReviewDialog>}
  </section>
}
