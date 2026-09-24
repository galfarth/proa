import type { DashboardFixture } from '../types'

type Props = { dashboard: DashboardFixture; onOpen: (label: string) => void }
export function PrioritiesPanel({ dashboard, onOpen }: Props) {
  return <section className="dashboard-panel dashboard-priorities" aria-labelledby="priorities-heading">
    <h2 id="priorities-heading">{dashboard.prioritiesTitle}</h2>
    <ul className="dashboard-priorities__list">{dashboard.priorities.map(priority => <li key={priority.title}><button type="button" className={`dashboard-priority${priority.urgent ? ' dashboard-priority--urgent' : ''}`} onClick={() => onOpen(priority.title)}><span><strong>{priority.title}</strong><small>{priority.description}</small></span><span className="dashboard-badge">{priority.badge}</span></button></li>)}</ul>
    <div className="dashboard-insight"><p className="dashboard-insight__label">{dashboard.insight.label}</p><h3>{dashboard.insight.title}</h3><p className="dashboard-insight__description">{dashboard.insight.lines.map(line => <span key={line}>{line}</span>)}</p><button type="button" className="dashboard-link" onClick={() => onOpen(dashboard.insight.link)}>{dashboard.insight.link} →</button></div>
  </section>
}
