import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { errorMessage } from '../quotation/api'
import { Heading, State } from '../quotation/ui'
import { CATEGORIES, KINDS } from './kinds'
import { NotificationList } from './NotificationList'
import { keyOf, useNotifications } from './useNotifications'

const ALL = 'Todas', UNREAD = 'Não lidas'

export function NotificationCenter() {
  const { items, unread, markRead, markAllRead, loading, error, reload, ready } = useNotifications()
  const [tab, setTab] = useState<string>(ALL)
  const visible = items.filter(item => KINDS[item.kind])
  const fresh = new Set(unread.map(keyOf))
  const inTab = (name: string) => visible.filter(item => name === ALL || (name === UNREAD ? fresh.has(keyOf(item)) : KINDS[item.kind].category === name))
  const shown = inTab(tab)
  return <section className="quote-page"><Heading title="Central de notificações" subtitle="Tudo o que aconteceu nos últimos 30 dias, do mais recente ao mais antigo.">{unread.length > 0 && <Button variant="outline" onClick={markAllRead}>Marcar todas como lidas</Button>}</Heading>
    {!ready ? <State>Selecione a empresa e a filial na barra superior.</State>
      : loading || error ? <State loading={loading} error={error ? errorMessage(error) : undefined} retry={reload} />
        : <>
          <nav className="quote-tabs" aria-label="Filtrar notificações">{[ALL, UNREAD, ...CATEGORIES].map(name => <button key={name} type="button" aria-pressed={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>{name} ({inTab(name).length})</button>)}</nav>
          <div className="notification-page">{shown.length ? <NotificationList items={shown} unread={unread} onOpen={markRead} /> : <State>{tab === UNREAD ? 'Você já leu tudo.' : 'Nenhuma novidade por aqui.'}</State>}</div>
        </>}
  </section>
}
