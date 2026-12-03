import { Link } from 'react-router'
import { deadlineHint } from './deadline'
import { dateLabel, money, quantity } from './format'
import type { Opportunity } from './types'
import { Badge } from './ui'

export function DeadlineHint({ deadline }: { deadline: string }) {
  const hint = deadlineHint(deadline)
  return <span className={`quote-deadline quote-deadline--${hint.tone}`}>{hint.label}</span>
}

/** Opportunities of a carrier: the operation, its deadline and the carrier's next step. */
export function OpportunityCards({ items }: { items: Opportunity[] }) {
  return <ul className="opportunity-list">{items.map(item => <OpportunityCard key={item.id} item={item} />)}</ul>
}

function OpportunityCard({ item }: { item: Opportunity }) {
  const { demand } = item
  const href = `/carrier/opportunities/${item.id}`
  const mine = item.my_proposals[0]
  const open = item.status === 'OPEN' && deadlineHint(item.deadline).tone !== 'closed'
  const facts = [
    ['Carga', `${demand.product} • ${demand.packaging}`],
    ['Volume', `${quantity(demand.volume)} ${demand.unit}`],
    ['Carregamento', `${dateLabel(demand.loading_date)} a ${dateLabel(demand.loading_end_date)}`],
    ['Embarcador', demand.company_name],
  ]
  return <li className={`opportunity-card${open ? ' opportunity-card--open' : ''}`}>
    <div className="opportunity-card__main">
      <div className="opportunity-card__top"><Link className="quote-link" to={href}>{item.code}</Link><Badge status={item.status} />{open && <DeadlineHint deadline={item.deadline} />}</div>
      <h2>{demand.origin} <span aria-hidden="true">→</span><span className="sr-only">para</span> {demand.destination}</h2>
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    <div className="opportunity-card__side">
      {mine ? <div className="opportunity-card__proposal"><small>Sua proposta</small><strong>{money(mine.freight_value)}</strong><Badge status={mine.status} /></div>
        : <div className="opportunity-card__proposal"><small>{open ? 'Propostas até' : 'Prazo'}</small><strong>{dateLabel(item.deadline)}</strong>{!open && <span>Você não enviou proposta</span>}</div>}
      {open && !mine && <Link className="button button--primary" to={`${href}/proposal`}>Enviar proposta</Link>}
      <Link className="quote-link" to={href}>Ver detalhes</Link>
    </div>
  </li>
}
