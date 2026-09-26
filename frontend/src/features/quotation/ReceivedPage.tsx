import { useState } from 'react'
import { useParams } from 'react-router'
import { useResource } from './api'
import type { Demand, Proposal } from './types'
import { Back, Badge, Field, Heading, State } from './ui'
import { dateLabel, money } from './format'
import './quotation.css'
export function ProposalCard({ proposal: p }: { proposal: Proposal }) {
  return <article className="quote-panel quote-proposal-card"><h2>{p.carrier_name}</h2><Badge status={p.status} /><p className="quote-price">{money(p.freight_value)}</p><p className="quote-muted">{p.price_per_ton ? `${money(p.price_per_ton)} / t` : 'Valor total da proposta'}</p><dl className="quote-facts">{[['Capacidade', `${Number(p.available_capacity).toLocaleString('pt-BR')} ${p.demand.unit}`], ['Veículo', p.vehicle_type], ['Validade', dateLabel(p.validity_date)], ['Disponibilidade', dateLabel(p.loading_availability)], ['Enviada em', dateLabel(p.created_at)], ['Pagamento', p.demand.payment_terms]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{p.notes && <p className="quote-caption">{p.notes}</p>}<p className="quote-caption">Seleção e contratação serão disponibilizadas na próxima fase.</p></article>
}
export function ReceivedPage() {
  const { id } = useParams()
  const [selected, setSelected] = useState('')
  const demand = useResource<Demand>(`/demands/${id}`)
  const bidId = selected || demand.data?.bids[0]?.id
  const proposals = useResource<Proposal[]>(bidId ? `/bids/${bidId}/proposals` : null)
  return <section className="quote-page"><Heading title="Propostas recebidas" subtitle={demand.data ? `${demand.data.code} • ${demand.data.origin} → ${demand.data.destination}` : 'Compare as propostas da cotação.'}><Back to={`/app/demands/${id}`} /></Heading>
    {demand.loading || demand.error ? <State loading={demand.loading} error={demand.error} retry={demand.reload} /> : <><div className="quote-info">{demand.data?.product} • {Number(demand.data?.volume).toLocaleString('pt-BR')} {demand.data?.unit} • Carregamento: {dateLabel(demand.data?.loading_date)} a {dateLabel(demand.data?.loading_end_date)}<strong>PROPOSTAS REAIS • SEM CLASSIFICAÇÃO AUTOMÁTICA</strong></div>{demand.data?.bids.length ? <>{demand.data.bids.length > 1 && <Field label="Rodada de cotação"><select value={bidId} onChange={e => setSelected(e.target.value)}>{demand.data.bids.map(b => <option value={b.id} key={b.id}>Rodada {b.round_number} — {b.code}</option>)}</select></Field>}<div style={{ marginTop: 24 }}>{proposals.loading || proposals.error ? <State loading={proposals.loading} error={proposals.error} retry={proposals.reload} /> : proposals.data?.length ? <div className="quote-proposals">{proposals.data.map(p => <ProposalCard key={p.id} proposal={p} />)}</div> : <State>Nenhuma proposta recebida nesta rodada.</State>}</div></> : <State>Publique um Bid para receber propostas.</State>}</>}
  </section>
}
