import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'

const labels = { SHIPPER: 'Embarcador', CARRIER: 'Transportadora', ADMIN: 'Administrador' }

/** Temporary authenticated destination, deliberately not a Dashboard. */
export function ProfilePage() {
  const { profile, signOut, error } = useAuth()
  const [leaving, setLeaving] = useState(false)
  if (!profile) return null
  return <main style={{ padding: '2rem' }}>
    <h1>Perfil autenticado: {labels[profile.profile_type]}</h1>
    <p>{profile.display_name}</p>
    <p>{profile.email}</p>
    <button type="button" disabled={leaving} onClick={async () => {
      setLeaving(true)
      await signOut()
      setLeaving(false)
    }}>{leaving ? 'Saindo…' : 'Sair'}</button>
    {error && <p role="alert">{error}</p>}
  </main>
}
