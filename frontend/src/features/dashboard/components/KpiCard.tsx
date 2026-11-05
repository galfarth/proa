import { AppIcon } from '../../../components/ui/AppIcon'
import { Link } from 'react-router'
import type { LiveMetric, Metric } from '../types'

export function KpiCard({ metric, onOpen }: { metric: Metric | LiveMetric; onOpen?: () => void }) {
  const liveMetric = 'href' in metric ? metric : null
  const interactive = !!liveMetric && !!onOpen
  return <article className={`dashboard-kpi dashboard-kpi--${metric.tone}`} aria-label={`${metric.label}: ${metric.value}`}>
    {interactive ? <button type="button" className="dashboard-kpi__summary-trigger" onClick={onOpen} aria-label={`Ver resumo de ${metric.label}`}>
      <span className="dashboard-kpi__header"><span>{metric.label}</span><span className="dashboard-kpi__summary-action">Resumo <AppIcon name={`kpi-${metric.tone}`} /></span></span>
    </button> : <div className="dashboard-kpi__header"><h2>{metric.label}</h2><AppIcon name={`kpi-${metric.tone}`} /></div>}
    {liveMetric && onOpen ? <Link className="dashboard-kpi__value" to={liveMetric.href} aria-label={`Abrir ${metric.label}: ${metric.value}`} title={`Abrir ${metric.label}`}>{metric.value}</Link> : <p className="dashboard-kpi__value">{metric.value}</p>}
    <p className="dashboard-kpi__detail">{metric.detail}</p>
  </article>
}
