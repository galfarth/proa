import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { ago, dayLabel, icons, KINDS } from './kinds'
import { keyOf, type Notification } from './useNotifications'
import './notifications.css'

type Line = { key: string; items: Notification[] }
type Props = { items: Notification[]; unread: Notification[]; onOpen: (items: Notification[]) => void; limit?: number }

/** Events by day; repeated ones of the same kind share a line. */
function byDay(items: Notification[], limit: number) {
  let count = 0
  const days = new Map<string, Line[]>()
  for (const item of items) {
    const day = dayLabel(item.created_at)
    const lines = days.get(day) ?? []
    const same = KINDS[item.kind].many && lines.find(line => line.items[0].kind === item.kind)
    if (same) same.items.push(item)
    else if (count < limit) { count++; lines.push({ key: keyOf(item), items: [item] }); days.set(day, lines) }
  }
  return [...days]
}

export function NotificationList({ items, unread, onOpen, limit = Infinity }: Props) {
  const fresh = new Set(unread.map(keyOf))
  return <>{byDay(items, limit).map(([day, lines]) => <section key={day} className="notification-day"><h3>{day}</h3><ul>{lines.map(line => {
      const [item] = line.items, kind = KINDS[item.kind]
      const many = line.items.length > 1 ? kind.many : undefined
      const isNew = line.items.some(entry => fresh.has(keyOf(entry)))
      const details = many ? [...new Set(line.items.map(entry => entry.party))] : [item.detail, kind.title(item).includes(item.code) ? null : item.code]
      return <li key={line.key}><Link to={many?.link ?? kind.link(item.target_id)} className={`notification notification--${kind.tone}${isNew ? ' notification--new' : ''}`} onClick={() => onOpen(line.items)}>
        <span className="notification__icon" aria-hidden="true"><span style={{ '--icon': `url("${icons[kind.category]}")` } as CSSProperties} /></span>
        <span className="notification__text">
          <strong>{many ? many.title(line.items.length) : kind.title(item)}</strong>
          <span>{details.filter(Boolean).join(' • ')}</span>
          {kind.action && <span className="notification__action">{many ? 'Ver oportunidades' : kind.action}</span>}
        </span>
        <span className="notification__side"><time dateTime={item.created_at}>{ago(item.created_at)}</time>{isNew && <span className="notification__dot"><span className="sr-only">Não lida</span></span>}</span>
      </Link></li>
    })}</ul></section>)}</>
}
