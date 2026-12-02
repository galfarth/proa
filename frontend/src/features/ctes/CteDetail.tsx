import { Link, useParams } from 'react-router'
import { useResource } from '../quotation/api'
import { Back, Heading, State } from '../quotation/ui'
import { dateLabel, money, quantity } from '../quotation/format'
import { type Cte, sourceNotes, validationLabels } from './types'
import '../quotation/quotation.css'
export function CteDetail({ carrier = false }: { carrier?: boolean }) {
  const { id } = useParams()
  const resource = useResource<Cte>(`/ctes/${id}`)
  if (resource.loading || resource.error || !resource.data) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  const c = resource.data
  return <section className="quote-page quote-detail"><Heading title={`CT-e ${c.number}`} subtitle={`${carrier ? c.company_name : c.carrier_name} • Emissão ${dateLabel(c.issue_date)}`}><Back to={carrier ? '/carrier/documents' : '/app/ctes'} /></Heading><p><span className={`quote-badge quote-badge--${c.validation_status.toLowerCase()}`}>{validationLabels[c.validation_status]}</span></p><div className="quote-panel"><dl className="quote-facts">{[['Chave de acesso', c.access_key || 'Não informada'], ['Contrato', c.contract_number], ['Série', c.series || 'Não informada'], ['Volume', `${quantity(c.volume)} ${c.unit}`], ['Valor do frete', money(c.freight_value)], ['Rota', `${c.origin} → ${c.destination}`]].map(([l, v]) => <div key={l}><dt>{l}</dt><dd style={{ overflowWrap: 'anywhere' }}>{v}</dd></div>)}</dl></div><div className="quote-details-bottom"><section className="quote-panel"><h2>Documento de transporte</h2><p>Valor declarado: <strong>{money(c.freight_value)}</strong></p><p className="quote-caption">{sourceNotes[c.document_source ?? 'MANUAL']}</p><Link className="quote-link" to={`${carrier ? '/carrier' : '/app'}/contracts/${c.contract_id}`}>Ver contrato {c.contract_number}</Link></section><section className="quote-panel"><h2>Conferência</h2><p>{c.has_divergence ? 'Documento com divergência identificada.' : c.validation_status === 'PENDING' ? 'Aguardando auditoria das condições contratadas.' : 'Conferência concluída.'}</p><p className="quote-caption">Contrato e participantes vinculados na origem do cadastro. A auditoria verifica as condições financeiras.</p></section></div></section>
}
