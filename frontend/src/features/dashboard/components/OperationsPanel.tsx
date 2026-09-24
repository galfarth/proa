import type { Operation } from '../types'

type Props = { title: string; subtitle: string; link: string; operations: Operation[]; onOpen: (label: string) => void }
export function OperationsPanel({ title, subtitle, link, operations, onOpen }: Props) {
  return <section className="dashboard-panel dashboard-operations" aria-labelledby="operations-heading">
    <h2 id="operations-heading" tabIndex={-1}>{title}</h2><p className="dashboard-panel__subtitle">{subtitle}</p>
    <ul className="dashboard-operations__list">{operations.map(operation => <li key={operation.id}>
      <button type="button" className={`dashboard-operation${operation.highlighted ? ' dashboard-operation--highlighted' : ''}`} onClick={() => onOpen(operation.id)}>
        <strong className="dashboard-operation__id">{operation.id}</strong>
        <span className="dashboard-operation__route"><span>{operation.route}</span><small>{operation.cargo}</small></span>
        <span className="dashboard-operation__status"><strong>{operation.status}</strong><small>{operation.deadline}</small></span>
      </button>
    </li>)}</ul>
    {!operations.length && <p className="dashboard-empty" role="status">Nenhum resultado para os filtros selecionados.</p>}
    <button type="button" className="dashboard-link" onClick={() => onOpen(link)}>{link} →</button>
  </section>
}
