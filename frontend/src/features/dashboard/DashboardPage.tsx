import { useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { useAuth } from '../auth/hooks/useAuth'
import type { AppLayoutContext } from '../../layouts/app/AppLayout'
import { KpiCard } from './components/KpiCard'
import { QuotationPanel } from './QuotationPanel'
import { useResource } from '../quotation/api'
import { State } from '../quotation/ui'
import { labels, dateLabel } from '../quotation/format'
import type { Demand, Opportunity, Page, Proposal } from '../quotation/types'
import type { Issue } from '../issues/types'
import { useOrganization } from '../organization/useOrganization'
import type { Period, Metric } from './types'
import './Dashboard.css'

type Total = { total: number }
export function DashboardPage() {
  const { profile } = useAuth(); const navigate = useNavigate(); const org = useOrganization()
  const { query } = useOutletContext<AppLayoutContext>()
  const carrier = profile?.profile_type === 'CARRIER'; const base = carrier ? '/carrier' : '/app'
  const [period, setPeriod] = useState<Period>(30)
  const ready = !!org.activeCompany && !!org.activeBranch
  const scope = new URLSearchParams({ company_id: org.activeCompany?.id ?? '', branch_id: org.activeBranch?.id ?? '' })
  const path = (name: string, params = '') => {
    if (!ready) return null
    const scoped = new URLSearchParams(scope)
    if (carrier && ['contracts', 'ctes'].includes(name)) { scoped.delete('company_id'); scoped.set('carrier_company_id', org.activeCompany!.id) }
    return `/${name}?${scoped}&${params}`
  }
  const live = useResource<Page<Demand | Opportunity>>(path(carrier ? 'opportunities' : 'demands', 'page_size=1'))
  const proposals = useResource<Page<Proposal>>(carrier ? path('me/proposals', 'page_size=1') : null)
  const contracts = useResource<Total>(path('contracts', 'status=ACTIVE&page_size=1'))
  const documents = useResource<Total>(path('ctes', `page_size=1${carrier ? '' : '&has_divergence=true'}`))
  const invoices = useResource<Total>(path('invoices', `page_size=1&status=${carrier ? 'SUBMITTED' : 'UNDER_AUDIT'}`))
  const issues = useResource<{ items: Issue[]; total: number }>(path('issues', 'status=OPEN&page_size=4'))
  const value = (r: { data?: Total }) => r.data ? String(r.data.total) : '—'
  const detail = (r: { error?: string; loading: boolean }) => r.error ? 'Indisponível • tente atualizar' : r.loading ? 'Carregando…' : 'Total atual da operação'
  if (!profile || profile.profile_type === 'ADMIN') return null
  const metrics: Metric[] = [
    { label: carrier ? 'Oportunidades abertas' : 'Demandas em cotação', value: live.data ? String(live.data.counts[carrier ? 'OPEN' : 'QUOTATION'] ?? 0) : '—', detail: detail(live), tone: 'info' },
    ...(carrier ? [{ label: 'Propostas enviadas', value: value(proposals), detail: detail(proposals), tone: 'neutral' as const }, { label: 'Propostas selecionadas', value: proposals.data ? String(proposals.data.counts.SELECTED ?? 0) : '—', detail: detail(proposals), tone: 'success' as const }] : []),
    { label: 'Contratos ativos', value: value(contracts), detail: detail(contracts), tone: 'success' },
    { label: carrier ? 'Documentos / CT-es' : 'CT-es com divergência', value: value(documents), detail: detail(documents), tone: 'neutral' },
    { label: carrier ? 'Cobranças enviadas' : 'Faturas em auditoria', value: value(invoices), detail: detail(invoices), tone: 'info' },
    { label: 'Pendências abertas', value: value(issues), detail: detail(issues), tone: 'warning' },
  ]
  const hour = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()))
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const counts = carrier ? proposals.data?.counts : live.data?.counts
  const distribution = Object.entries(counts ?? {}).filter(([, value]) => value > 0)
  const max = Math.max(1, ...distribution.map(([, value]) => value))
  return <div className="dashboard">
    <PageHeader title={`${greeting}, ${profile.display_name.split(' ')[0]}`} subtitle="Veja o resumo da sua operação."><Button onClick={() => navigate(carrier ? '/carrier/opportunities' : '/app/demands/new')} disabled={!ready}>{carrier ? 'Ver oportunidades' : 'Nova demanda'}</Button></PageHeader>
    <div className="proa-dashboard-context"><span>{carrier ? 'Painel da transportadora' : 'Visão operacional'}</span><time dateTime={new Date().toISOString()}>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Sao_Paulo' }).format(new Date())}</time><span>Dados atuais da API</span></div>
    <div className="dashboard-metrics" aria-label="Indicadores da operação">{metrics.map(metric => <KpiCard key={metric.label} metric={metric} />)}</div>
    <div className="proa-section-heading"><h2>Operação recente</h2><label className="dashboard-period"><span className="sr-only">Período das operações</span><select value={period} onChange={event => setPeriod(Number(event.target.value) as Period)}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select></label></div>
    <div className="dashboard-panels"><QuotationPanel carrier={carrier} query={query} period={period} /><section className="dashboard-panel dashboard-priorities"><h2>Pendências abertas</h2><p className="dashboard-panel__subtitle">Acompanhe as solicitações que precisam de tratamento.</p>{issues.loading || issues.error ? <State loading={issues.loading} error={issues.error} retry={issues.reload} /> : issues.data?.items.length ? <ul className="dashboard-priorities__list">{issues.data.items.map(i => <li key={i.id}><Link className={`dashboard-priority${i.severity === 'CRITICAL' ? ' dashboard-priority--urgent' : ''}`} to={`${base}/issues/${i.id}`}><span><strong>{i.title}</strong><small>{i.code} • {i.due_date ? dateLabel(i.due_date) : 'Prazo não definido'}</small></span><Badge status={i.severity}>{({ CRITICAL: 'Crítica', HIGH: 'Alta', MEDIUM: 'Média', LOW: 'Baixa' } as Record<string, string>)[i.severity]}</Badge></Link></li>)}</ul> : <State>Nenhuma pendência aberta no contexto selecionado.</State>}<Link className="dashboard-link" to={`${base}/issues`}>Ver pendências →</Link></section></div>
    <section className="dashboard-panel proa-distribution"><h2>{carrier ? 'Propostas por status' : 'Demandas por status'}</h2><p className="dashboard-panel__subtitle">Distribuição atual • independente do período da lista</p>{distribution.length ? <dl>{distribution.map(([status, value]) => <div key={status}><dt>{labels[status] || status}</dt><dd><span className="proa-bar"><span style={{ width: `${value / max * 100}%` }} /></span><strong>{value}</strong></dd></div>)}</dl> : <p className="quote-caption">Sem dados disponíveis para apresentar a distribuição.</p>}</section>
  </div>
}
