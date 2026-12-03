import { useOrganization } from '../organization/useOrganization'
import { useNavigate } from 'react-router'
import { OperationsPanel } from './components/OperationsPanel'
import { useResource } from '../quotation/api'
import { State } from '../quotation/ui'
import { dateLabel, quantity } from '../quotation/format'
import '../quotation/quotation.css'
import type { Demand, Opportunity, Page } from '../quotation/types'
export function QuotationPanel({ carrier, query, period }: { carrier: boolean; query: string; period: number }) {
  const org = useOrganization()
  const navigate = useNavigate()
  const root = carrier ? '/carrier/opportunities' : '/app/demands'
  const from = new Date(); from.setUTCDate(from.getUTCDate() - period)
  const params = new URLSearchParams({ company_id: org.activeCompany?.id ?? '', branch_id: org.activeBranch?.id ?? '', q: query, page_size: '4', date_from: from.toISOString().slice(0, 10) })
  // "Disponíveis" are only the Bids that still accept a proposal.
  if (carrier) params.set('status', 'OPEN')
  const resource = useResource<Page<Demand | Opportunity>>(org.activeCompany && org.activeBranch ? `/${carrier ? 'opportunities' : 'demands'}?${params}` : null)
  if (!org.activeCompany || !org.activeBranch) return <section className="dashboard-panel"><State>Selecione a empresa e a filial para consultar as operações.</State></section>
  if (resource.loading || resource.error) return <section className="dashboard-panel"><State loading={resource.loading} error={resource.error} retry={resource.reload} /></section>
  const items = resource.data?.items ?? []
  const total = resource.data?.total ?? 0
  return <OperationsPanel title={carrier ? 'Oportunidades disponíveis' : 'Demandas e Bids'} subtitle={carrier ? `${total} ${total === 1 ? 'aberta' : 'abertas'} para envio de proposta` : `${total} nos últimos ${period} dias`} empty={query ? 'Nenhum resultado para os filtros selecionados.' : carrier ? 'Nenhuma oportunidade aberta no período.' : 'Nenhuma demanda no período.'} link={carrier ? 'Ver oportunidades' : 'Ver demandas e Bids'} operations={items.map(item => {
    const demand = 'demand' in item ? item.demand : item
    return { id: item.code, route: `${demand.origin} → ${demand.destination}`, cargo: `${demand.product} • ${quantity(demand.volume)} ${demand.unit}`, status: item.status, ...('deadline' in item ? { date: `Até ${dateLabel(item.deadline)}`, deadline: item.deadline } : { date: `Criada em ${dateLabel(item.created_at)}` }) }
  })} onOpen={code => { const item = items.find(i => i.code === code); navigate(item ? `${root}/${item.id}` : root) }} />
}
