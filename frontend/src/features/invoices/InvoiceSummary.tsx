import { SortableHead } from '../../components/ui/SortableHead'
import { useSortedRows } from '../../hooks/useSortedRows'
import { Link } from 'react-router'
import { dateLabel, money, quantity } from '../quotation/format'
import type { Invoice } from './types'

/** Invoice reconciliation laid out as the Figma LIVE frame 145:6277. */

const responsibleLabels: Record<string, string> = { CARRIER: 'Transportadora', SHIPPER: 'Embarcador' }
const auditStatusLabels: Record<string, string> = { PENDING: 'Pendente', UNDER_REVIEW: 'Em análise', APPROVED: 'Aprovada', DIVERGENT: 'Com divergência' }

function signedMoney(value: number) { return `${value > 0 ? '+ ' : value < 0 ? '− ' : ''}${money(String(Math.abs(value)))}` }

export function InvoiceKpis({ invoice }: { invoice: Invoice }) {
  const expected = invoice.expected_total == null ? null : Number(invoice.expected_total)
  const divergence = invoice.divergence == null ? null : Number(invoice.divergence)
  const documental = Number(invoice.difference)
  const undefinedCount = invoice.ctes.filter(cte => cte.expected_value == null).length
  const message = documental !== 0
    ? `O total informado difere da soma dos CT-es em ${signedMoney(documental)}.`
    : divergence && expected
      ? `O valor faturado está ${signedMoney(divergence)} (${(divergence / expected * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%) em relação ao contratado. Confira os CT-es destacados.`
      : expected == null && invoice.ctes.length
        ? `${undefinedCount} CT-e(s) sem valor definido pelo contrato (volume parcial ou preço por viagem). A auditoria indica como regularizar.`
        : ''
  return <section className="quote-panel invoice-kpis" aria-label="Resumo da fatura">
    <dl>
      <div><dt>Total faturado</dt><dd>{money(invoice.total_value)}</dd><small>Valor informado pela transportadora</small></div>
      <div><dt>Esperado pelo contrato</dt><dd>{expected == null ? 'Não definido' : money(invoice.expected_total)}</dd><small>Soma das condições contratadas</small></div>
      <div><dt>Divergência</dt><dd className={divergence ? 'invoice-kpis__bad' : divergence === 0 ? 'invoice-kpis__ok' : ''}>{divergence == null ? '—' : divergence === 0 ? 'Nenhuma' : signedMoney(divergence)}</dd><small>{divergence == null ? 'Depende do valor esperado' : 'Faturado menos esperado'}</small></div>
      <div><dt>CT-es agrupados</dt><dd className="invoice-kpis__count">{invoice.cte_count}</dd><small>Soma dos CT-es: {money(invoice.ctes_total)}</small></div>
    </dl>
    {message && <p className={`invoice-kpis__note${documental !== 0 || divergence ? ' invoice-kpis__note--bad' : ''}`} role="status">{message}</p>}
  </section>
}

const cteGap = (cte: Invoice['ctes'][number]) => cte.expected_value == null ? null : Number(cte.freight_value) - Number(cte.expected_value)

type Verdict = { tone: 'ok' | 'bad' | 'open'; label: string; reason?: string }

/** Whether the CT-e matches the contract and passed the last audit. */
function verdict(cte: Invoice['ctes'][number], invoice: Invoice): Verdict {
  // A returned or resent invoice was corrected after that audit.
  const findings = ['DRAFT', 'SUBMITTED'].includes(invoice.status) ? [] : invoice.audit?.findings ?? []
  const failed = findings.filter(finding => finding.documents.includes(cte.number)).map(finding => finding.title)
  if (cteGap(cte)) return { tone: 'bad', label: 'Divergente', reason: failed[0] ?? 'Valor diferente do contrato' }
  if (failed.length) return { tone: 'bad', label: 'Divergente', reason: failed.join(', ') }
  if (cte.expected_value == null && invoice.audit?.status !== 'APPROVED') return { tone: 'open', label: 'A conferir', reason: 'Sem valor definido pelo contrato' }
  return { tone: 'ok', label: 'Conforme' }
}

export function InvoiceCtes({ invoice, base, carrier }: { invoice: Invoice; base: string; carrier: boolean }) {
  const table = useSortedRows(invoice.ctes, { code: cte => cte.number, volume: cte => Number(cte.volume), expected: cte => cte.expected_value == null ? null : Number(cte.expected_value), value: cte => Number(cte.freight_value), check: cte => ['bad', 'open', 'ok'].indexOf(verdict(cte, invoice).tone) })
  return <section className="quote-panel invoice-ctes">
    <h2>CT-es da fatura</h2>
    <p className="quote-caption">Uma fatura pode agrupar vários documentos de transporte.</p>
    <div className="quote-table-wrap"><table className="quote-table">
      <SortableHead columns={[['code', 'CT-e'], ['volume', 'Volume'], ['expected', 'Esperado'], ['value', 'Faturado'], ['check', 'Conferência']]} sort={table.sort} onSort={table.onSort} />
      <tbody>{table.rows.map(cte => {
        const difference = cteGap(cte)
        const check = verdict(cte, invoice)
        return <tr key={cte.id} className={`invoice-row--${check.tone}`}>
          <td><Link className="quote-link" to={`${base}/${carrier ? 'documents' : 'ctes'}/${cte.id}`}>{cte.number}</Link><small><Link className="quote-link" to={`${base}/contracts/${cte.contract_id}`}>{cte.contract_number}</Link>{cte.document_source === 'PROA_GENERATED' && ' · Gerado pelo PROA'}</small></td>
          <td>{quantity(cte.volume)} {cte.unit}</td>
          <td className="invoice-muted">{cte.expected_value == null ? 'Não definido' : money(cte.expected_value)}</td>
          <td><strong>{money(cte.freight_value)}</strong></td>
          <td><span className={`invoice-verdict invoice-verdict--${check.tone}`}><span aria-hidden="true">{{ ok: '✓', bad: '✕', open: '?' }[check.tone]}</span>{check.label}</span>{difference ? <small className="invoice-bad">{signedMoney(difference)}</small> : check.reason && <small>{check.reason}</small>}</td>
        </tr>
      })}</tbody>
    </table></div>
    <p className="invoice-ctes__total">Soma dos CT-es: <strong>{money(invoice.ctes_total)}</strong></p>
  </section>
}

type Check = { ok: boolean; label: string }

export function PreAudit({ invoice }: { invoice: Invoice }) {
  const documental = Number(invoice.difference)
  const valueGaps = invoice.ctes.filter(cte => cte.expected_value != null && Number(cte.expected_value) !== Number(cte.freight_value)).length
  const undefinedCount = invoice.ctes.filter(cte => cte.expected_value == null).length
  const checks: Check[] = [
    { ok: invoice.cte_count > 0, label: `${invoice.cte_count} CT-e(s) vinculado(s)` },
    { ok: documental === 0, label: documental === 0 ? 'Soma documental confere' : `Soma dos CT-es difere em ${signedMoney(documental)}` },
    { ok: valueGaps === 0, label: valueGaps ? `${valueGaps} divergência(s) de valor` : 'Valores conforme o contrato' },
    ...(undefinedCount ? [{ ok: false, label: `${undefinedCount} CT-e(s) sem valor definido pelo contrato` }] : []),
    { ok: invoice.due_date >= invoice.issue_date, label: `Vencimento em ${dateLabel(invoice.due_date)}` },
  ]
  return <ul className="invoice-checks" aria-label="Pré-auditoria">{checks.map(check => <li key={check.label} className={check.ok ? '' : 'invoice-checks--bad'}><span aria-hidden="true">{check.ok ? '✓' : '!'}</span>{check.label}<span className="sr-only">{check.ok ? ' — conforme' : ' — requer atenção'}</span></li>)}</ul>
}

export function AuditFindings({ invoice, carrier }: { invoice: Invoice; carrier: boolean }) {
  const audit = invoice.audit
  if (!audit) return <p className="quote-caption">A auditoria detalhará cada regra e permitirá aprovar, solicitar correção ou gerar pendência.</p>
  return <div className="invoice-findings">
    <p><strong>Última auditoria {carrier ? audit.code : <Link className="quote-link" to={`/app/audits/${audit.id}`}>{audit.code}</Link>}</strong> · {auditStatusLabels[audit.status] ?? audit.status} · {dateLabel(audit.created_at)}</p>
    {!audit.findings.length ? <p className="invoice-findings__ok">Nenhuma divergência encontrada.</p> : <ol>{audit.findings.map(finding => <li key={finding.rule}>
      <strong>{finding.title}</strong>
      {finding.amount != null && Number(finding.amount) !== 0 && <span className="invoice-bad"> {signedMoney(Number(finding.amount))}</span>}
      {finding.documents.length > 0 && <small>CT-e(s): {finding.documents.join(', ')}</small>}
      <p>{finding.guidance}</p>
      {finding.responsible && <small>Responsável pela regularização: {responsibleLabels[finding.responsible] ?? finding.responsible}</small>}
    </li>)}</ol>}
  </div>
}
