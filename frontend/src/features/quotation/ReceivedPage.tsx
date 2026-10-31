import { DirectContractAction } from './DirectContractDialog'
import { FleetCompatibility } from './FleetCompatibility'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { useResource } from './api'
import type { Comparison, ComparisonProposal, Demand } from './types'
import { Back, Badge, Field, Heading, State } from './ui'
import { dateLabel, labels, money, quantity } from './format'
import { SelectionDialog } from './SelectionDialog'
import { ComparisonTable } from './ComparisonTable'
import { statuses } from './statuses'
import './quotation.css'

function ProposalCard({ proposal: p, checked, disabled, onCheck, onSelect }: { proposal: ComparisonProposal; checked: boolean; disabled: boolean; onCheck: () => void; onSelect: () => void }) {
  return <article className="quote-panel quote-proposal-card"><h2>{p.carrier_name}</h2><Badge status={p.status} /><p className="quote-price">{money(p.freight_value)}</p><p className="quote-muted">{p.price_per_ton ? `${money(p.price_per_ton)} / t` : 'Valor total da proposta'}</p><div className="quote-objective">{p.is_lowest_price && <span>Menor preço</span>}{p.is_price_tied && <span>Empate de valor</span>}{p.expires_first && <span>Expira primeiro</span>}</div><p className="quote-caption">Diferença para menor preço vigente: {money(p.difference_from_lowest)}</p><dl className="quote-facts">{[['Capacidade', `${quantity(p.available_capacity)} ${p.demand.unit}`], ['Veículo', p.vehicle_type || 'Não informado'], ['Validade', dateLabel(p.validity_date)], ['Disponibilidade', dateLabel(p.loading_availability)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><details className="quote-extra"><summary>Detalhes da proposta</summary><FleetCompatibility assessment={p.compatibility_snapshot} /><p className="quote-caption">Enviada em {dateLabel(p.created_at)} • {p.code}</p><p className="quote-caption">Pagamento: {p.demand.payment_terms}</p><p className="quote-caption">{p.notes || 'Sem observações.'}</p></details><div className="quote-proposal-actions"><label className="quote-compare-check"><input type="checkbox" checked={checked} disabled={disabled} onChange={onCheck} />Comparar {p.carrier_name}</label><Button disabled={!p.can_select} onClick={onSelect}>Selecionar</Button></div></article>
}

function BidProposals({ bidId, onChanged }: { bidId: string; onChanged: () => void }) {
  const resource = useResource<Comparison>(`/bids/${bidId}/comparison`)
  const [checked, setChecked] = useState<string[]>([])
  const [comparing, setComparing] = useState(false)
  const [confirm, setConfirm] = useState<ComparisonProposal>()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState('price')
  const [success, setSuccess] = useState('')
  if (resource.loading || resource.error || !resource.data) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  const data = resource.data
  const proposals = data.proposals.filter(p => (!status || p.status === status) && `${p.carrier_name} ${p.code} ${p.vehicle_type}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')))
  if (order === 'date') proposals.sort((a, b) => b.created_at.localeCompare(a.created_at))
  if (order === 'validity') proposals.sort((a, b) => a.validity_date.localeCompare(b.validity_date))
  const selected = data.proposals.filter(p => checked.includes(p.id))
  return <><p><Badge status={data.bid.status} /></p>{success && <p role="status" className="quote-info">{success}</p>}<div className="quote-toolbar quote-received-toolbar"><Field label="Buscar transportadora, proposta ou veículo" value={search} onChange={e => setSearch(e.target.value)} /><Field label="Status"><select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}><option value="">Todos</option>{statuses.proposals.map(s => <option key={s} value={s}>{labels[s]}</option>)}</select></Field><Field label="Ordenar"><select aria-label="Ordenar" value={order} onChange={e => setOrder(e.target.value)}><option value="price">Menor valor</option><option value="date">Mais recentes</option><option value="validity">Validade</option></select></Field><Button variant="outline" onClick={() => { setSearch(''); setStatus(''); setOrder('price') }}>Limpar filtros</Button><Button disabled={selected.length < 2} onClick={() => setComparing(true)}>Comparar ({selected.length}/4)</Button></div>{comparing && selected.length >= 2 && <ComparisonTable proposals={selected} onSelect={setConfirm} onClose={() => setComparing(false)} />}{proposals.length ? <div className="quote-proposals">{proposals.map(p => <ProposalCard key={p.id} proposal={p} checked={checked.includes(p.id)} disabled={!checked.includes(p.id) && checked.length >= 4} onCheck={() => setChecked(current => current.includes(p.id) ? current.filter(id => id !== p.id) : current.length < 4 ? [...current, p.id] : current)} onSelect={() => setConfirm(p)} />)}</div> : <State>{data.proposals.length ? 'Nenhum resultado para os filtros.' : 'Nenhuma proposta recebida nesta rodada.'}</State>}{confirm && <SelectionDialog proposal={confirm} bidId={bidId} onClose={() => setConfirm(undefined)} onSaved={() => { resource.reload(); onChanged(); setSuccess('Proposta selecionada. O Bid está com decisão registrada.') }} />}</>
}

export function ReceivedPage() {
  const { id } = useParams()
  const [selected, setSelected] = useState('')
  const demand = useResource<Demand>(`/demands/${id}`)
  const bidId = selected || demand.data?.bids[0]?.id
  return <section className="quote-page"><Heading title="Propostas recebidas" subtitle={demand.data ? `${demand.data.code} • ${demand.data.origin} → ${demand.data.destination}` : 'Compare as propostas da cotação.'}><Back to={`/app/demands/${id}`} />{demand.data && demand.data.bids.find(b => b.id === bidId) && <DirectContractAction bid={demand.data.bids.find(b => b.id === bidId)!} demand={demand.data} />}</Heading>{demand.loading || demand.error ? <State loading={demand.loading} error={demand.error} retry={demand.reload} /> : <><div className="quote-info">{demand.data?.product} • {quantity(demand.data?.volume || '0')} {demand.data?.unit} • Carregamento: {dateLabel(demand.data?.loading_date)} a {dateLabel(demand.data?.loading_end_date)}<strong>Compare até 4 propostas. A decisão é do Embarcador.</strong></div>{bidId ? <>{demand.data!.bids.length > 1 && <Field label="Rodada de cotação"><select value={bidId} onChange={e => setSelected(e.target.value)}>{demand.data!.bids.map(b => <option value={b.id} key={b.id}>Rodada {b.round_number} — {b.code}</option>)}</select></Field>}<BidProposals key={bidId} bidId={bidId} onChanged={demand.reload} /></> : <State>Publique um Bid para receber propostas.</State>}</>}</section>
}
