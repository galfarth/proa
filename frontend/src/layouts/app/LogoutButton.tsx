import { useState } from 'react'
import { useAuth } from '../../features/auth/hooks/useAuth'
import { AppIcon } from '../../components/ui/AppIcon'

export function LogoutButton() {
  const { signOut } = useAuth()
  const [leaving, setLeaving] = useState(false)
  return <button type="button" className="app-icon-button app-logout" aria-label={leaving ? 'Saindo…' : 'Sair'} title="Sair" disabled={leaving} onClick={async () => {
    setLeaving(true)
    try { await signOut() } finally { setLeaving(false) }
  }}><AppIcon name="logout" /></button>
}
