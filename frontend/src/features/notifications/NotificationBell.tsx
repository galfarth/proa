import { AppIcon } from '../../components/ui/AppIcon'
import { useNotifications } from './useNotifications'
import './notifications.css'

export function NotificationBell({ onOpen }: { onOpen: () => void }) {
  const { unread } = useNotifications()
  return <button type="button" className="app-icon-button app-notifications" aria-label="Notificações" aria-describedby={unread ? 'notification-count' : undefined} onClick={onOpen}>
    <AppIcon name="notifications" />
    {unread > 0 && <span id="notification-count" className="notification-count">{unread > 9 ? '9+' : unread}<span className="sr-only"> não vistas</span></span>}
  </button>
}
