import { SelectionSummary } from './SelectionSummary'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useResource } from './api'
import type { Demand, Operation, Opportunity } from './types'
import { Back, Badge, Heading, State } from './ui'
import { dateLabel, money } from './format'
import './quotation.css'
export function OperationFacts({ demand, deadline }: { demand: Operation; deadline?: string }) {
  return <dl className="quote-facts">{[['Origem', demand.origin], ['Destino', demand.destination], ['Produto / embalagem', `${demand.product} • ${demand.packaging}`], ['Volume', `${Number(demand.volume).toLocaleString('pt-BR')} ${demand.unit}`], ['Janela de carregamento', `${dateLabel(demand.loading_date)} a ${dateLabel(demand.loading_end_date)}`], ['Prazo do Bid', dateLabel(deadline)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
export function DetailPage({ carrier = false }: { carrier?: boolean }) {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const resource = useResource<Demand | Opportunity>(`/${carrier ? 'opportunities' : 'demands'}/${id}`)
  if (resource.loading || resource.error || !resource.data) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  const item = resource.data
  const demand = 'demand' in item ? item.demand : item
  const bids = 'bids' in item ? item.bids : [item]
  const bid = bids[0]
  const own = 'my_proposals' in item ? item.my_proposals : []
  const message: unknown = location.state?.success
  return <section className="quote-page quote-detail"><Heading title={item.code} subtitle={`${demand.origin} → ${demand.destination} • ${demand.product}`}><Back to={carrier ? '/carrier/opportunities' : '/app/demands'} />{carrier ? item.status === 'OPEN' && <Link className="button button--primary" to={`/carrier/opportunities/${id}/proposal`}>{own.length ? 'Proposta por outra empresa' : 'Enviar proposta'}</Link> : <Link className="button button--primary" to={`/app/demands/${id}/proposals`}>Ver propostas</Link>}</Heading>
    {typeof message === 'string' && <p className="quote-success" role="status">{message}<button type="button" aria-label="Fechar confirmação" onClick={() => navigate(location.pathname, { replace: true, state: null })}>×</button></p>}<p><Badge status={item.status} /></p>
    {carrier && 'disclosed_target' in item && item.disclosed_target && <div className="quote-info">Valor-alvo divulgado: {money(item.disclosed_target)}</div>}{carrier && 'own_price_rank' in item && item.own_price_rank && <div className="quote-info">Posição de preço da sua proposta: {item.own_price_rank}º. Empates não definem vencedor.</div>}<div className="quote-panel"><h2 className="sr-only">Resumo da operação</h2><OperationFacts demand={demand} deadline={bid?.deadline} />{demand.delivery_information && <p className="quote-caption">Entrega: {demand.delivery_information}</p>}{demand.vehicle_requirements && <p className="quote-caption">Veículo: {demand.vehicle_requirements}</p>}{!carrier && 'operational_notes' in item && item.operational_notes && <p className="quote-caption">Observações internas: {item.operational_notes}</p>}</div>
    {!carrier && bid && <SelectionSummary bidId={bid.id} onChanged={resource.reload} />}
    <div className="quote-details-bottom"><section className="quote-panel"><h2>Linha do tempo</h2><p className="quote-muted">Eventos registrados nesta cotação.</p><ul className="quote-timeline">{!carrier && <li>Demanda criada<small>{dateLabel(demand.created_at)}{'created_by_name' in item && ` • ${item.created_by_name}`}</small></li>}{bids.map(b => <li key={b.id}>Rodada {b.round_number} • <Badge status={b.status} /><small>{b.publication_date ? `Publicada em ${dateLabel(b.publication_date)}` : 'Ainda não publicada'} • Prazo: {dateLabel(b.deadline)}</small></li>)}{own.map(p => <li key={p.id}>Proposta enviada • {p.carrier_name}<small>{dateLabel(p.created_at)} • {money(p.freight_value)}</small></li>)}</ul>{!carrier && <Link className="quote-link" to={`/app/demands/${id}/edit`}>{item.status === 'DRAFT' ? 'Editar e publicar demanda' : item.status === 'DECISION' ? 'Preparar nova rodada' : ''}</Link>}</section><section className="quote-panel"><h2>{carrier ? 'Condições da oportunidade' : 'Apoio à decisão'}</h2><p className="quote-muted">{carrier ? 'Confira as condições antes de enviar sua proposta.' : 'Informações comerciais e acompanhamento das propostas.'}</p><dl className="quote-facts"><div><dt>Pagamento</dt><dd>{demand.payment_terms}</dd></div><div><dt>Validade mínima</dt><dd>{demand.minimum_validity_days} dias</dd></div><div><dt>Prazo para propostas</dt><dd>{dateLabel(bid?.deadline)}</dd></div></dl><p className="quote-caption">Reajuste: {demand.adjustment || 'Não informado'}</p>{!carrier && 'target_value' in item && <><p className="quote-caption">Valor-alvo interno: {money(item.target_value)}</p><p className="quote-caption">{item.proposal_count} proposta(s) recebida(s) em todas as rodadas.</p>{item.commercial_notes && <p className="quote-caption">Observações comerciais internas: {item.commercial_notes}</p>}<div className="quote-info"><strong>ANÁLISE PREDITIVA</strong>Disponível em uma próxima fase. Nenhuma estimativa foi calculada para esta demanda.</div></>}{carrier && <div className="quote-info">Concorrência fechada: sua empresa visualiza apenas suas próprias propostas. O envio não representa contratação.</div>}</section></div>
  </section>
}
