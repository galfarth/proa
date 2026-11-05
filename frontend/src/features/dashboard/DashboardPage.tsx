import { ChartValue } from '../../components/charts/DataChart'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
const AnalyticsPanel = lazy(() => import('../analytics/AnalyticsPanel'))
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
import { labels, dateLabel, money } from '../quotation/format'
import type { Demand, Opportunity, Page, Proposal } from '../quotation/types'
import type { Issue } from '../issues/types'
import { useOrganization } from '../organization/useOrganization'
import type { Period, LiveMetric } from './types'
import './Dashboard.css'

export function DashboardPage() {
  const { profile } = useAuth(); const navigate = useNavigate(); const org = useOrganization()
  const { query } = useOutletContext<AppLayoutContext>()
  const carrier = profile?.profile_type === 'CARRIER'; const base = carrier ? '/carrier' : '/app'
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [selectedMetric, setSelectedMetric] = useState<LiveMetric | null>(null)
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
  const summary = useResource<Record<string, number | string>>(path('dashboard/summary'))
  const metric = (key: string) => summary.data ? String(summary.data[key] ?? '—') : '—'
  const issues = useResource<{ items: Issue[]; total: number }>(path('issues', 'status=OPEN&page_size=4'))
  const detail = (r: { error?: string; loading: boolean }) => r.error ? 'Indisponível • tente atualizar' : r.loading ? 'Carregando…' : 'Total atual da operação'
  if (!profile || profile.profile_type === 'ADMIN') return null
  const shipperDefinitions: Record<string, { label: string; summary: string; href: string }> = {
    open_demands: { label: 'Demandas abertas', summary: 'Demandas em rascunho ou em cotação no contexto atual.', href: '/app/demands' },
    active_bids: { label: 'Bids ativos', summary: 'Bids abertos vinculados às demandas desta empresa e filial.', href: '/app/demands' },
    received_proposals: { label: 'Propostas recebidas', summary: 'Propostas registradas nos Bids desta empresa e filial.', href: '/app/demands' },
    active_contracts: { label: 'Contratos ativos', summary: 'Contratos ativos vinculados à empresa e filial selecionadas.', href: '/app/contracts' },
    ctes: { label: 'CT-es', summary: 'Conhecimentos de transporte associados aos contratos deste contexto.', href: '/app/ctes' },
    divergent_ctes: { label: 'CT-es com divergência', summary: 'CT-es marcados com divergência na conferência.', href: '/app/ctes?has_divergence=true' },
    invoices_pending_audit: { label: 'Faturas aguardando auditoria', summary: 'Faturas enviadas ou em auditoria, ainda sem encerramento da análise.', href: '/app/invoices?status=UNDER_AUDIT' },
    divergent_invoices: { label: 'Faturas divergentes', summary: 'Faturas classificadas como divergentes. O valor total não equivale à diferença apurada.', href: '/app/invoices?status=DIVERGENT' },
    open_issues: { label: 'Pendências abertas', summary: 'Pendências abertas ou em tratamento vinculadas às auditorias do contexto.', href: '/app/issues' },
    critical_issues: { label: 'Pendências críticas', summary: 'Pendências críticas ainda abertas ou em tratamento.', href: '/app/issues?severity=CRITICAL' },
    value_in_divergent_invoices: { label: 'Valor em faturas divergentes', summary: 'Soma do valor integral das faturas divergentes; não representa apenas o valor da divergência.', href: '/app/invoices?status=DIVERGENT' },
  }
  const carrierDefinitions: Record<string, { label: string; summary: string; href: string }> = {
    opportunities: { label: 'Oportunidades abertas', summary: 'Bids abertos visíveis para esta transportadora.', href: '/carrier/opportunities' },
    proposals: { label: 'Propostas enviadas', summary: 'Propostas próprias registradas para a filial selecionada.', href: '/carrier/proposals' },
    selected_proposals: { label: 'Propostas selecionadas', summary: 'Propostas próprias selecionadas pelo embarcador.', href: '/carrier/proposals?status=SELECTED' },
    active_contracts: { label: 'Contratos ativos', summary: 'Contratos ativos desta transportadora e filial.', href: '/carrier/contracts' },
    ctes: { label: 'Documentos / CT-es', summary: 'CT-es vinculados aos contratos desta transportadora.', href: '/carrier/documents' },
    sent_invoices: { label: 'Cobranças enviadas', summary: 'Faturas submetidas por esta transportadora e não canceladas.', href: '/carrier/invoices' },
    divergent_invoices: { label: 'Faturas divergentes', summary: 'Faturas classificadas como divergentes pelo processo de auditoria.', href: '/carrier/invoices?status=DIVERGENT' },
    open_issues: { label: 'Pendências abertas', summary: 'Pendências abertas ou em tratamento atribuídas a esta transportadora.', href: '/carrier/issues' },
  }
  const definitions = carrier ? carrierDefinitions : shipperDefinitions
  const specifications = Object.keys(definitions)
  const metrics: LiveMetric[] = specifications.map(key => {
    const definition = definitions[key]
    return { key, ...definition, value: key === 'value_in_divergent_invoices' ? summary.data ? money(String(summary.data[key] ?? 0)) : '—' : metric(key), detail: detail(summary), tone: key.includes('divergent') || key.includes('critical') ? 'warning' : 'info' }
  })
  const hour = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()))
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const counts = carrier ? proposals.data?.counts : live.data?.counts
  const distribution = Object.entries(counts ?? {}).filter(([, value]) => value > 0)
  const max = Math.max(1, ...distribution.map(([, value]) => value))
  return <div className="dashboard">
    <PageHeader title={`${greeting}, ${profile.display_name.split(' ')[0]}`} subtitle="Veja o resumo da sua operação."><Button className="dashboard-primary" onClick={() => navigate(carrier ? '/carrier/opportunities' : '/app/demands/new')} disabled={!ready}>{carrier ? 'Ver oportunidades' : <><span aria-hidden="true">＋</span> Nova demanda</>}</Button></PageHeader>
    <div className="proa-dashboard-context"><span>{carrier ? 'Painel da transportadora' : 'Visão operacional'}</span><time dateTime={new Date().toISOString()}>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Sao_Paulo' }).format(new Date())}</time><span>Dados atuais da API</span></div>
    <div className="dashboard-metrics" aria-label="Indicadores da operação">{metrics.map(metric => <KpiCard key={metric.key} metric={metric} onOpen={() => setSelectedMetric(metric)} />)}</div>
    <Button variant="outline" disabled={!ready} onClick={()=>setAnalyticsOpen(v=>!v)}>{analyticsOpen?'Ocultar análise por período':'Abrir análise por período'}</Button>
    {analyticsOpen && ready && <Suspense fallback={<State loading />}><AnalyticsPanel key={org.scopeKey} companyId={org.activeCompany!.id} branchId={org.activeBranch!.id} carrier={carrier}/></Suspense>}
    <div className="proa-section-heading"><h2>Operação recente</h2><label className="dashboard-period"><span className="sr-only">Período das operações</span><select value={period} onChange={event => setPeriod(Number(event.target.value) as Period)}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select></label></div>
    <div className="dashboard-panels"><QuotationPanel carrier={carrier} query={query} period={period} /><section className="dashboard-panel dashboard-priorities"><h2>Pendências abertas</h2><p className="dashboard-panel__subtitle">Acompanhe as solicitações que precisam de tratamento.</p>{issues.loading || issues.error ? <State loading={issues.loading} error={issues.error} retry={issues.reload} /> : issues.data?.items.length ? <ul className="dashboard-priorities__list">{issues.data.items.map(i => <li key={i.id}><Link className={`dashboard-priority${i.severity === 'CRITICAL' ? ' dashboard-priority--urgent' : ''}`} to={`${base}/issues/${i.id}`}><span><strong>{i.title}</strong><small>{i.code} • {i.due_date ? dateLabel(i.due_date) : 'Prazo não definido'}</small></span><Badge status={i.severity}>{({ CRITICAL: 'Crítica', HIGH: 'Alta', MEDIUM: 'Média', LOW: 'Baixa' } as Record<string, string>)[i.severity]}</Badge></Link></li>)}</ul> : <State>Nenhuma pendência aberta no contexto selecionado.</State>}<Link className="dashboard-link" to={`${base}/issues`}>Ver pendências →</Link></section></div>
    <section className="dashboard-panel proa-distribution"><h2>{carrier ? 'Propostas por status' : 'Demandas por status'}</h2><p className="dashboard-panel__subtitle">Distribuição atual • independente do período da lista</p>{distribution.length ? <dl>{distribution.map(([status, value]) => <div key={status}><dt>{labels[status] || status}</dt><dd><ChartValue label={`${labels[status] || status}: ${value} registros`}><span className="proa-bar"><span style={{ width: `${value / max * 100}%` }} /></span><strong>{value}</strong></ChartValue></dd></div>)}</dl> : <p className="quote-caption">Sem dados disponíveis para apresentar a distribuição.</p>}</section>
    {selectedMetric && <MetricSummaryDialog metric={selectedMetric} company={org.activeCompany?.name ?? 'Empresa ativa'} branch={org.activeBranch?.name ?? 'Filial ativa'} onClose={() => setSelectedMetric(null)} />}
  </div>
}

function MetricSummaryDialog({ metric, company, branch, onClose }: { metric: LiveMetric; company: string; branch: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])
  return <dialog ref={ref} className="dashboard-summary-dialog" aria-labelledby="dashboard-summary-title" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <header className="dashboard-summary-dialog__header"><div><p className="dashboard-summary-dialog__eyebrow">Resumo do indicador</p><h2 id="dashboard-summary-title">{metric.label}</h2></div><button type="button" className="dashboard-summary-dialog__close" onClick={onClose} aria-label="Fechar resumo">×</button></header>
    <p className="dashboard-summary-dialog__value">{metric.value}</p>
    <p className="dashboard-summary-dialog__description">{metric.summary}</p>
    <p className="dashboard-summary-dialog__scope"><strong>Escopo consultado</strong><br />{company} · {branch}<br />{metric.detail === 'Carregando…' ? 'Atualizando os dados pela API…' : metric.detail === 'Indisponível • tente atualizar' ? 'A API não disponibilizou os dados desta consulta.' : 'Dados atuais retornados pela API do PROA.'}</p>
    <footer className="dashboard-summary-dialog__actions"><Button variant="outline" onClick={onClose}>Fechar</Button><Link className="button button--primary dashboard-summary-dialog__open" to={metric.href} onClick={onClose}>Abrir tela relacionada</Link></footer>
  </dialog>
}
