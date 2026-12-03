import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { errorMessage } from '../quotation/api'
import { money } from '../quotation/format'
import { Heading, State } from '../quotation/ui'
import { isNew, useNotifications, type Notification } from './useNotifications'
import './notifications.css'

type Tone = 'info' | 'success' | 'warning' | 'danger'
type Kind = { title: string; tone: Tone; link: (id: string) => string }

const KINDS: Record<string, Kind> = {
  PROPOSAL_RECEIVED: { title: 'Proposta recebida', tone: 'info', link: id => `/app/demands/${id}/proposals` },
  BID_CLOSED: { title: 'Cotação encerrada: escolha a proposta', tone: 'warning', link: id => `/app/demands/${id}/proposals` },
  INVOICE_RECEIVED: { title: 'Fatura recebida', tone: 'info', link: id => `/app/invoices/${id}` },
  AUDIT_DIVERGENT: { title: 'Divergência na fatura', tone: 'danger', link: id => `/app/audits/${id}` },
  ISSUE_RESOLVED: { title: 'Pendência resolvida pela transportadora', tone: 'success', link: id => `/app/issues/${id}` },
  OPPORTUNITY: { title: 'Nova oportunidade de frete', tone: 'info', link: id => `/carrier/opportunities/${id}` },
  PROPOSAL_SELECTED: { title: 'Sua proposta foi selecionada', tone: 'success', link: id => `/carrier/opportunities/${id}` },
  PROPOSAL_NOT_SELECTED: { title: 'Sua proposta não foi selecionada', tone: 'warning', link: id => `/carrier/opportunities/${id}` },
  CONTRACT_CREATED: { title: 'Contrato gerado', tone: 'success', link: id => `/carrier/contracts/${id}` },
  INVOICE_DIVERGENT: { title: 'Divergência na sua fatura', tone: 'danger', link: id => `/carrier/invoices/${id}` },
  INVOICE_APPROVED: { title: 'Fatura aprovada para pagamento', tone: 'success', link: id => `/carrier/invoices/${id}` },
  INVOICE_RETURNED: { title: 'Fatura devolvida para correção', tone: 'danger', link: id => `/carrier/invoices/${id}` },
  ISSUE_OPENED: { title: 'Pendência aberta para você', tone: 'danger', link: id => `/carrier/issues/${id}` },
}

const dayLabel = (value: string) => new Date(value).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

function Entry({ item, fresh }: { item: Notification; fresh: boolean }) {
  const kind = KINDS[item.kind]
  const amount = item.amount === null ? null : item.kind === 'AUDIT_DIVERGENT' ? `Diferença de ${money(item.amount)}` : money(item.amount)
  return <li><Link to={kind.link(item.target_id)} className={`notification notification--${kind.tone}`}>
    <span className="notification__text"><strong>{kind.title}{fresh && <em>Nova</em>}</strong><span>{[item.code, item.party, item.detail].filter(Boolean).join(' • ')}</span></span>
    <span className="notification__side">{amount && <strong>{amount}</strong>}<time dateTime={item.created_at}>{new Date(item.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time></span>
  </Link></li>
}

export function NotificationCenter() {
  const { items, seen, loading, error, reload, markSeen, ready } = useNotifications()
  // Opening the page marks everything as seen, but the new ones stay flagged until leaving it.
  const [seenBefore] = useState(seen)
  useEffect(() => { markSeen() }, [markSeen])
  const visible = items.filter(item => KINDS[item.kind])
  const days = [...new Set(visible.map(item => dayLabel(item.created_at)))]
  return <section className="quote-page"><Heading title="Central de notificações" subtitle="Propostas, contratos, faturas e pendências dos últimos 30 dias." />
    {!ready ? <State>Selecione a empresa e a filial na barra superior.</State>
      : loading || error ? <State loading={loading} error={error ? errorMessage(error) : undefined} retry={reload} />
        : !visible.length ? <State>Nenhuma novidade nos últimos 30 dias.</State>
          : days.map(day => <section key={day} className="notification-day"><h2>{day}</h2><ul>{visible.filter(item => dayLabel(item.created_at) === day).map(item => <Entry key={`${item.kind}:${item.target_id}:${item.code}`} item={item} fresh={isNew(item, seenBefore)} />)}</ul></section>)}
  </section>
}
