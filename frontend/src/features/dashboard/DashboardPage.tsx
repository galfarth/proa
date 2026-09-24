import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { Button } from '../../components/ui/Button'
import { AppIcon } from '../../components/ui/AppIcon'
import { useAuth } from '../auth/hooks/useAuth'
import type { AppLayoutContext } from '../../layouts/app/AppLayout'
import { dashboards } from './fixtures/dashboards'
import { KpiCard } from './components/KpiCard'
import { OperationsPanel } from './components/OperationsPanel'
import { PrioritiesPanel } from './components/PrioritiesPanel'
import type { Period } from './types'
import './Dashboard.css'

export function DashboardPage() {
  const { profile } = useAuth()
  const { query, notifyUnavailable } = useOutletContext<AppLayoutContext>()
  const [period, setPeriod] = useState<Period>(30)
  if (!profile || profile.profile_type === 'ADMIN') return null
  const dashboard = dashboards[profile.profile_type]
  const normalized = query.trim().toLocaleLowerCase('pt-BR')
  const operations = dashboard.operations.filter(row => row.ageDays <= period && `${row.id} ${row.route} ${row.cargo} ${row.status}`.toLocaleLowerCase('pt-BR').includes(normalized))
  return <div className="dashboard">
    <div className="dashboard-heading"><div><h1>{dashboard.title}</h1><p>{dashboard.subtitle}</p></div><div className="dashboard-heading__actions">
      <label className="dashboard-period"><span className="sr-only">Período dos dados demonstrativos</span><select value={period} onChange={event => setPeriod(Number(event.target.value) as Period)}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select></label>
      <Button className="dashboard-primary" onClick={() => {
        if (profile.profile_type === 'CARRIER') { const heading = document.getElementById('operations-heading'); heading?.scrollIntoView({ block: 'center' }); heading?.focus() }
        else notifyUnavailable(dashboard.action)
      }}><AppIcon name="plus" />{dashboard.action}</Button>
    </div></div>
    <div className="dashboard-metrics" aria-label="Indicadores demonstrativos">{dashboard.metrics[period].map(metric => <KpiCard key={metric.label} metric={metric} />)}</div>
    <div className="dashboard-panels"><OperationsPanel title={dashboard.listTitle} subtitle={dashboard.listSubtitle} link={dashboard.listLink} operations={operations} onOpen={notifyUnavailable} /><PrioritiesPanel dashboard={dashboard} onOpen={notifyUnavailable} /></div>
    <p className="dashboard-demo">Dados demonstrativos • Indicadores, operações e insights ilustrativos; não representam sua operação real.</p>
  </div>
}
