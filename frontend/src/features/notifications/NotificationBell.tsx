import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Loading } from '../../components/feedback/Loading'
import { AppIcon } from '../../components/ui/AppIcon'
import { errorMessage } from '../quotation/api'
import { KINDS } from './kinds'
import { NotificationList } from './NotificationList'
import { keyOf, useNotifications, type Notification } from './useNotifications'

const TOAST_MS = 8_000

/** Bell of the top bar: unread count, the latest events and a notice when one arrives. */
export function NotificationBell({ page }: { page: string }) {
  const { items, unread, markRead, markAllRead, loading, error, ready } = useNotifications()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const visible = items.filter(item => KINDS[item.kind])
  const arrived = useArrival(visible, !loading && ready)
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [open])
  const follow = (opened: Notification[]) => { markRead(opened); setOpen(false) }
  return <div className="notification-bell" ref={container}>
    <button ref={trigger} type="button" className="app-icon-button app-notifications" aria-label="Notificações" aria-expanded={open} aria-describedby={unread.length ? 'notification-count' : undefined} onClick={() => setOpen(!open)}><AppIcon name="notifications" /></button>
    {unread.length > 0 && <span id="notification-count" className="notification-count">{unread.length > 9 ? '9+' : unread.length}<span className="sr-only"> não lidas</span></span>}
    {open && <section className="notification-panel" aria-label="Últimas notificações">
      <header><h2>Notificações</h2>{unread.length > 0 && <button type="button" className="quote-link" onClick={markAllRead}>Marcar todas como lidas</button>}</header>
      <div className="notification-panel__list">
        {!ready ? <p className="notification-empty">Selecione a empresa e a filial na barra superior.</p>
          : loading ? <Loading compact title="Buscando novidades" />
            : error ? <p className="notification-empty" role="alert">{errorMessage(error)}</p>
              : visible.length ? <NotificationList items={visible} unread={unread} onOpen={follow} limit={6} /> : <p className="notification-empty">Nenhuma novidade nos últimos 30 dias.</p>}
      </div>
      <footer><Link className="quote-link" to={page} onClick={() => setOpen(false)}>Ver todas as notificações</Link></footer>
    </section>}
    {arrived && !open && <div className="notification-toast" role="status"><NotificationList items={[arrived]} unread={[arrived]} onOpen={follow} /></div>}
  </div>
}

/** The newest event that arrived while the page was open, for a few seconds. */
function useArrival(items: Notification[], loaded: boolean) {
  const known = useRef<string | null>(null)
  const [arrived, setArrived] = useState<Notification | null>(null)
  const latest = items[0]
  const key = latest ? keyOf(latest) : ''
  useEffect(() => {
    // Another branch starts over: its history is not news.
    const previous = known.current
    known.current = loaded ? key : null
    if (loaded && previous !== null && previous !== key && latest) setArrived(latest)
    // The event is identified by its key; the object changes on every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loaded])
  useEffect(() => {
    if (!arrived) return
    const timer = setTimeout(() => setArrived(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [arrived])
  return arrived
}
