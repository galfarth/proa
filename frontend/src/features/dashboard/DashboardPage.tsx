import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { Button } from '../../components/ui/Button'
import { AppIcon } from '../../components/ui/AppIcon'
import { useAuth } from '../auth/hooks/useAuth'
import type { AppLayoutContext } from '../../layouts/app/AppLayout'
import { dashboards } from './fixtures/dashboards'
import { KpiCard } from './components/KpiCard'
import { QuotationPanel } from './QuotationPanel'
import { useResource } from '../quotation/api'
import type { Demand, Opportunity, Page } from '../quotation/types'
import { PrioritiesPanel } from './components/PrioritiesPanel'
import type { Period } from './types'
import './Dashboard.css'
import { useOrganization } from '../organization/useOrganization'

export function DashboardPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const org = useOrganization()
  const scope = new URLSearchParams({ page_size: '1', company_id: org.activeCompany?.id ?? '', branch_id: org.activeBranch?.id ?? '' }).toString()
  const live = useResource<Page<Demand | Opportunity>>(profile && profile.profile_type !== 'ADMIN' && org.activeCompany && org.activeBranch ? `/${profile.profile_type === 'CARRIER' ? 'opportunities' : 'demands'}?${scope}` : null)
  const proposals = useResource<Page<Demand>>(profile?.profile_type === 'CARRIER' && org.activeCompany && org.activeBranch ? `/me/proposals?${scope}` : null)
  const { query, notifyUnavailable } = useOutletContext<AppLayoutContext>()
  const [period, setPeriod] = useState<Period>(30)
  if (!profile || profile.profile_type === 'ADMIN') return null
  const dashboard = dashboards[profile.profile_type]
  return <div className="dashboard">
    <div className="dashboard-heading"><div><h1>{dashboard.title}</h1><p>{dashboard.subtitle}</p></div><div className="dashboard-heading__actions">
      <label className="dashboard-period"><span className="sr-only">Período dos dados demonstrativos</span><select value={period} onChange={event => setPeriod(Number(event.target.value) as Period)}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select></label>
      <Button disabled={!org.activeCompany || !org.activeBranch} className="dashboard-primary" onClick={() => {
        navigate(profile.profile_type === 'CARRIER' ? '/carrier/opportunities' : '/app/demands/new')
      }}><AppIcon name="plus" />{dashboard.action}</Button>
    </div></div>
    <div className="dashboard-metrics" aria-label="Indicadores demonstrativos">{dashboard.metrics[period].map((metric, index) => <KpiCard key={metric.label} metric={index === 0 ? { ...metric, label: profile.profile_type === 'CARRIER' ? 'Oportunidades abertas' : 'Demandas em cotação', value: live.data ? String(live.data.counts[profile.profile_type === 'CARRIER' ? 'OPEN' : 'QUOTATION'] ?? 0) : '—', detail: live.error ? 'API indisponível' : 'Dados reais • total atual' } : index === 1 && profile.profile_type === 'CARRIER' ? { ...metric, value: proposals.data ? String(proposals.data.total) : '—', detail: proposals.error ? 'API indisponível' : 'Dados reais • total enviado' } : metric} />)}</div>
    <div className="dashboard-panels"><QuotationPanel carrier={profile.profile_type === 'CARRIER'} query={query} period={period} /><PrioritiesPanel dashboard={dashboard} onOpen={notifyUnavailable} /></div>
    <p className="dashboard-demo">Demandas e oportunidades: dados reais. Demais indicadores, prioridades e insights: dados demonstrativos.</p>
  </div>
}