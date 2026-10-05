import { useSafety } from '../../features/safety/context'
import { useState } from 'react'
import { useAuth } from '../../features/auth/hooks/useAuth'
import { AppIcon } from '../../components/ui/AppIcon'

export function LogoutButton({ showLabel = false }: { showLabel?: boolean }) {
  const safety = useSafety()
  const { signOut } = useAuth()
  const [leaving, setLeaving] = useState(false)
  return <button type="button" className={`app-icon-button app-logout${showLabel ? ' app-logout--label' : ''}`} aria-label={leaving ? 'Saindo…' : 'Sair'} title="Sair" disabled={leaving} onClick={() => safety.requestLeave(() => { void (async () => {
    setLeaving(true)
    try { await signOut() } finally { setLeaving(false) }
  })() })}><AppIcon name="logout" />{showLabel && <span className="app-nav-label">{leaving ? 'Saindo…' : 'Sair'}</span>}</button>
}
