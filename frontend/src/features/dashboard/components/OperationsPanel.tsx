import { DeadlineHint } from '../../quotation/OpportunityCards'
import { Badge } from '../../quotation/ui'
import type { OperationRow } from '../types'

type Props = { title: string; subtitle: string; link: string; empty: string; operations: OperationRow[]; onOpen: (label: string) => void }
export function OperationsPanel({ title, subtitle, link, empty, operations, onOpen }: Props) {
  return <section className="dashboard-panel dashboard-operations" aria-labelledby="operations-heading">
    <h2 id="operations-heading" tabIndex={-1}>{title}</h2><p className="dashboard-panel__subtitle">{subtitle}</p>
    <ul className="dashboard-operations__list">{operations.map(operation => <li key={operation.id}>
      <button type="button" className="dashboard-operation" onClick={() => onOpen(operation.id)}>
        <span className="dashboard-operation__route"><small className="dashboard-operation__id">{operation.id}</small><span>{operation.route}</span><small>{operation.cargo}</small></span>
        <span className="dashboard-operation__status"><Badge status={operation.status} />{operation.deadline && <DeadlineHint deadline={operation.deadline} />}<small>{operation.date}</small></span>
      </button>
    </li>)}</ul>
    {!operations.length && <p className="dashboard-empty" role="status">{empty}</p>}
    <button type="button" className="dashboard-link" onClick={() => onOpen(link)}>{link} →</button>
  </section>
}
