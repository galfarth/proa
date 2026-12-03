import contracts from '../../assets/dashboard/contracts.svg'
import demands from '../../assets/dashboard/demands.svg'
import invoices from '../../assets/dashboard/invoices.svg'
import issues from '../../assets/dashboard/issues.svg'
import { money } from '../quotation/format'
import type { Notification } from './useNotifications'

export type Category = 'Cotações' | 'Contratos' | 'Faturas' | 'Pendências'
type Kind = {
  category: Category
  tone: 'info' | 'success' | 'warning' | 'danger'
  title: (item: Notification) => string
  /** Set when someone has to do something: the label of that next step. */
  action?: string
  link: (id: string) => string
  /** Several of them on the same day become a single line. */
  many?: { title: (count: number) => string; link: string }
}

export const CATEGORIES: Category[] = ['Cotações', 'Contratos', 'Faturas', 'Pendências']
export const icons: Record<Category, string> = { Cotações: demands, Contratos: contracts, Faturas: invoices, Pendências: issues }

const worth = (item: Notification) => item.amount === null ? '' : ` de ${money(item.amount)}`

export const KINDS: Record<string, Kind> = {
  PROPOSAL_RECEIVED: { category: 'Cotações', tone: 'info', title: i => `${i.party} enviou uma proposta${worth(i)}`, action: 'Avaliar proposta', link: id => `/app/demands/${id}/proposals` },
  BID_CLOSED: { category: 'Cotações', tone: 'warning', title: i => `O prazo da cotação ${i.code} acabou`, action: 'Escolher proposta', link: id => `/app/demands/${id}/proposals` },
  INVOICE_RECEIVED: { category: 'Faturas', tone: 'info', title: i => `${i.party} enviou uma fatura${worth(i)}`, link: id => `/app/invoices/${id}` },
  AUDIT_DIVERGENT: { category: 'Faturas', tone: 'danger', title: i => Number(i.amount) ? `Fatura ${i.code} com diferença${worth(i)}` : `Fatura ${i.code} com divergência`, action: 'Ver divergência', link: id => `/app/audits/${id}` },
  ISSUE_RESOLVED: { category: 'Pendências', tone: 'success', title: i => `A transportadora resolveu a pendência ${i.code}`, link: id => `/app/issues/${id}` },
  OPPORTUNITY: { category: 'Cotações', tone: 'info', title: i => `${i.party} abriu uma cotação de frete`, action: 'Ver oportunidade', link: id => `/carrier/opportunities/${id}`, many: { title: count => `${count} novas oportunidades de frete`, link: '/carrier/opportunities' } },
  PROPOSAL_SELECTED: { category: 'Cotações', tone: 'success', title: i => `Sua proposta${worth(i)} foi escolhida`, link: id => `/carrier/opportunities/${id}` },
  PROPOSAL_NOT_SELECTED: { category: 'Cotações', tone: 'warning', title: i => `Sua proposta${worth(i)} não foi escolhida`, link: id => `/carrier/opportunities/${id}` },
  CONTRACT_CREATED: { category: 'Contratos', tone: 'success', title: i => `Contrato${worth(i)} fechado com ${i.party}`, link: id => `/carrier/contracts/${id}` },
  INVOICE_DIVERGENT: { category: 'Faturas', tone: 'danger', title: i => `Divergência na sua fatura${worth(i)}`, action: 'Ver divergência', link: id => `/carrier/invoices/${id}` },
  INVOICE_APPROVED: { category: 'Faturas', tone: 'success', title: i => `Sua fatura${worth(i)} foi aprovada para pagamento`, link: id => `/carrier/invoices/${id}` },
  INVOICE_RETURNED: { category: 'Faturas', tone: 'danger', title: i => `${i.party} devolveu sua fatura${worth(i)}`, action: 'Corrigir fatura', link: id => `/carrier/invoices/${id}` },
  ISSUE_OPENED: { category: 'Pendências', tone: 'danger', title: i => `A pendência ${i.code} espera sua resposta`, action: 'Responder', link: id => `/carrier/issues/${id}` },
}

/** "agora", "há 5 min", "há 3 h"; older events show their time and day. */
export function ago(value: string) {
  const date = new Date(value), minutes = Math.floor((Date.now() - date.getTime()) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  if (minutes < 60 * 12) return `há ${Math.floor(minutes / 60)} h`
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${time}`
}

export function dayLabel(value: string) {
  const date = new Date(value), yesterday = new Date()
  if (date.toDateString() === yesterday.toDateString()) return 'Hoje'
  yesterday.setDate(yesterday.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem'
  return date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}
