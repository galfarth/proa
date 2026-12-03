import { Link, useParams } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { contractStatuses } from '../contracts/types'
import { invoiceStatuses } from '../invoices/types'
import { useResource } from '../quotation/api'
import { dateLabel, money, quantity } from '../quotation/format'
import { Back, Heading, State } from '../quotation/ui'
import { type CteDetailData, type CteSource, sourceNotes, validationLabels } from './types'
import '../quotation/quotation.css'
import './cte-detail.css'

const sourceTags: Record<CteSource, string> = { XML: 'XML fiscal', PROA_GENERATED: 'Gerado pelo PROA', DEMONSTRATION: 'Demonstração', MANUAL: 'Registro manual' }
const pricingLabels: Record<string, string> = { PER_TON: 'Por tonelada', PER_TRIP: 'Por viagem', TOTAL: 'Valor total' }
const checks: Record<string, { title: string; text: string }> = {
  VALID: { title: 'Conferido', text: 'Rota, volume e participantes batem com o contrato. A auditoria da fatura confirma os valores cobrados.' },
  PENDING: { title: 'Aguardando conferência', text: 'O documento ainda não passou pela auditoria das condições contratadas.' },
  DIVERGENT: { title: 'Divergência encontrada', text: 'Algum dado não bate com o contrato. Veja a auditoria da fatura para o detalhe e a orientação de correção.' },
}

/** Groups the 44-digit access key in blocks of four, as printed on the DACTE. */
const accessKey = (value: string) => value.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ')

export function CteDetail({ carrier = false }: { carrier?: boolean }) {
  const { id } = useParams()
  const resource = useResource<CteDetailData>(`/ctes/${id}`)
  if (resource.loading || resource.error || !resource.data) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  const c = resource.data
  const base = carrier ? '/carrier' : '/app'
  const source = c.document_source ?? 'MANUAL'
  const check = c.has_divergence ? checks.DIVERGENT : checks[c.validation_status] ?? checks.PENDING
  const contracted = c.contracted_volume ? Number(c.contracted_volume) : null
  const documented = Number(c.documented_volume ?? c.volume)
  const share = contracted ? Math.min(100, Math.round((documented / contracted) * 100)) : null
  const terms = c.contract_terms ?? {}
  const cents = (value: number) => Math.round(value * 100) / 100
  const brl = (value: number) => money(String(value))
  const inTons = c.unit === 't' && Number(c.volume) > 0
  const billedPerTon = inTons ? cents(Number(c.freight_value) / Number(c.volume)) : null
  // Without a price per ton, only a freight the contract defines for this CT-e can be compared.
  const contractedPerTon = !inTons ? null : terms.pricing_basis === 'PER_TON' && terms.price_per_ton ? Number(terms.price_per_ton)
    : c.expected_value != null ? cents(Number(c.expected_value) / Number(c.volume)) : null
  const freightRows = [
    { label: 'Por tonelada', unit: '/t', contracted: contractedPerTon, billed: billedPerTon },
    { label: 'Frete deste CT-e', unit: '', contracted: c.expected_value == null ? null : Number(c.expected_value), billed: Number(c.freight_value) },
  ].filter(row => row.billed != null)
  const tone = c.has_divergence ? 'danger' : c.validation_status === 'VALID' ? 'success' : 'warning'

  return <section className="quote-page quote-detail cte-detail">
    <Heading title={`CT-e ${c.number}`} subtitle={`${carrier ? c.company_name : c.carrier_name} • Emissão ${dateLabel(c.issue_date)}`}><Back to={carrier ? '/carrier/documents' : '/app/ctes'} /></Heading>
    <div className="cte-detail__tags">
      <Badge status={c.has_divergence ? 'DIVERGENT' : c.validation_status}>{c.has_divergence ? 'Divergente' : validationLabels[c.validation_status] ?? c.validation_status}</Badge>
      <span className="cte-tag">{sourceTags[source]}</span>
      {c.status !== 'REGISTERED' && <Badge status="CANCELLED">{c.status === 'CANCELLED' ? 'Cancelado' : 'Substituído'}</Badge>}
    </div>

    <div className="cte-detail__route" aria-label="Rota">
      <div><small>Origem</small><strong>{c.origin}</strong></div>
      <span aria-hidden="true">→</span>
      <div><small>Destino</small><strong>{c.destination}</strong></div>
    </div>

    <div className="cte-detail__kpis">
      <article><small>Valor do frete</small><strong>{money(c.freight_value)}</strong>{billedPerTon != null && <span>{brl(billedPerTon)}/t cobrados</span>}</article>
      <article><small>Volume transportado</small><strong>{quantity(c.volume)} {c.unit}</strong>{c.vehicle ? <span>Veículo {c.vehicle.index} de {c.vehicle.count} do contrato</span> : contracted != null && <span>de {quantity(contracted)} {c.unit} contratados</span>}</article>
      <article><small>Emissão</small><strong>{dateLabel(c.issue_date)}</strong><span>Série {c.series || '—'}</span></article>
      <article className={`cte-detail__check cte-detail__check--${tone}`}><small>Conferência</small><strong>{check.title}</strong><span>{c.has_divergence ? 'Ver auditoria da fatura' : 'Contra o contrato'}</span></article>
    </div>

    <section className="quote-panel cte-detail__freight">
      <h2>Frete contratado e cobrado</h2>
      <div className="quote-table-wrap"><table className="quote-table">
        <thead><tr><th scope="col">Valor</th><th scope="col">Contratado</th><th scope="col">Cobrado</th><th scope="col">Diferença</th></tr></thead>
        <tbody>{freightRows.map(row => {
          const gap = row.contracted == null ? null : cents(row.billed! - row.contracted)
          return <tr key={row.label}>
            <td><strong>{row.label}</strong></td>
            <td>{row.contracted == null ? 'Não definido' : brl(row.contracted) + row.unit}</td>
            <td><strong>{brl(row.billed!)}{row.unit}</strong></td>
            <td className={gap == null ? undefined : gap ? 'cte-detail__gap' : 'cte-detail__match'}>{gap == null ? '—' : gap ? `${gap > 0 ? '+' : '−'} ${brl(Math.abs(gap))}${row.unit}` : 'Sem diferença'}</td>
          </tr>
        })}</tbody>
      </table></div>
    </section>

    <div className="cte-detail__grid">
      <section className="quote-panel">
        <h2>Carga</h2>
        <dl className="cte-detail__facts">
          <div><dt>Produto</dt><dd>{terms.product || '—'}</dd></div>
          <div><dt>Embalagem</dt><dd>{terms.packaging || '—'}</dd></div>
          <div><dt>Veículo</dt><dd>{terms.vehicle_type || '—'}</dd></div>
          <div><dt>Volume deste CT-e</dt><dd>{quantity(c.volume)} {c.unit}</dd></div>
        </dl>
        {c.vehicle && <p className="cte-detail__vehicle" role="note"><strong>Um CT-e por veículo.</strong> Este documento cobre o veículo {c.vehicle.index} de {c.vehicle.count}. O PROA dividiu o contrato em cargas de até {quantity(c.vehicle.capacity_t)} t ({c.vehicle.capacity_source}).</p>}
        {share != null && <div className="cte-detail__progress">
          <div className="cte-detail__progress-head"><span>Volume documentado no contrato</span><strong>{quantity(documented)} de {quantity(contracted!)} {c.unit} · {share}%</strong></div>
          <div className="cte-detail__bar" role="progressbar" aria-label="Volume documentado no contrato" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}><span style={{ width: `${share}%` }} /></div>
        </div>}
      </section>

      <section className="quote-panel">
        <h2>Contrato</h2>
        <dl className="cte-detail__facts">
          <div><dt>Número</dt><dd><Link className="quote-link" to={`${base}/contracts/${c.contract_id}`}>{c.contract_number}</Link></dd></div>
          <div><dt>Situação</dt><dd>{c.contract_status ? contractStatuses[c.contract_status] ?? c.contract_status : '—'}</dd></div>
          <div><dt>Base de preço</dt><dd>{terms.pricing_basis ? pricingLabels[terms.pricing_basis] ?? terms.pricing_basis : '—'}</dd></div>
          <div><dt>Frete contratado</dt><dd>{c.contracted_freight ? money(c.contracted_freight) : '—'}</dd></div>
          {terms.payment_terms && <div className="cte-detail__wide"><dt>Pagamento</dt><dd>{terms.payment_terms}</dd></div>}
        </dl>
      </section>

      <section className="quote-panel">
        <h2>Faturamento</h2>
        {c.invoice ? <div className="cte-detail__invoice">
          <div><Link className="quote-link cte-detail__invoice-number" to={`${base}/invoices/${c.invoice.id}`}>{c.invoice.invoice_number}</Link><Badge status={c.invoice.status}>{invoiceStatuses[c.invoice.status] ?? c.invoice.status}</Badge></div>
          <p className="quote-caption">Vencimento {dateLabel(c.invoice.due_date)}. A auditoria compara o valor cobrado com o contrato.</p>
        </div> : <p className="cte-detail__empty">Ainda não faturado.{carrier ? ' Inclua este CT-e em uma cobrança em Faturamento.' : ' Ele aparece aqui quando a transportadora enviar a fatura.'}</p>}
      </section>

      <section className="quote-panel">
        <h2>Documento fiscal</h2>
        <dl className="cte-detail__facts">
          <div className="cte-detail__wide"><dt>Chave de acesso</dt><dd className={c.access_key ? 'cte-detail__key' : undefined}>{c.access_key ? accessKey(c.access_key) : 'Não informada'}</dd></div>
          <div><dt>Número / série</dt><dd>{c.number} / {c.series || '—'}</dd></div>
          <div><dt>Origem do registro</dt><dd>{sourceTags[source]}</dd></div>
        </dl>
        <p className="quote-caption">{sourceNotes[source]}</p>
      </section>
    </div>

    <section className={`quote-panel cte-detail__summary cte-detail__summary--${tone}`}>
      <h2>Conferência: {check.title.toLowerCase()}</h2>
      <p>{check.text}</p>
      {c.invoice && <Link className="quote-link" to={`${base}/invoices/${c.invoice.id}`}>Abrir fatura {c.invoice.invoice_number}</Link>}
    </section>
  </section>
}
