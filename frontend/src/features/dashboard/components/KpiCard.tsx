import { AppIcon } from '../../../components/ui/AppIcon'
import type { Metric } from '../types'

export function KpiCard({ metric }: { metric: Metric }) {
  return <article className={`dashboard-kpi dashboard-kpi--${metric.tone}`} aria-label={`${metric.label}: ${metric.value}`}>
    <div className="dashboard-kpi__header"><h2>{metric.label}</h2><AppIcon name={`kpi-${metric.tone}`} /></div>
    <p className="dashboard-kpi__value">{metric.value}</p><p className="dashboard-kpi__detail">{metric.detail}</p>
  </article>
}
