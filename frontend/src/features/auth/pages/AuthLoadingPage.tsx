import { Navigate, useLocation } from 'react-router'
import { AuthLayout } from '../../../layouts/AuthLayout'
import { AuthLoadingState } from '../components/AuthLoadingState'
import { useAuth } from '../hooks/useAuth'
import { profileRoutes } from '../types'

export function AuthLoadingPage() {
  const location = useLocation()
  const { status, profile } = useAuth()
  if (status === 'authenticated' && profile) {
    const fallback = profileRoutes[profile.profile_type]
    const returnTo: unknown = location.state?.returnTo
    const safe = typeof returnTo === 'string' && (returnTo === fallback || returnTo.startsWith(`${fallback}/`) || returnTo.startsWith(`${fallback}?`))
    return <Navigate to={safe ? returnTo : fallback} replace />
  }
  if (status !== 'loading') return <Navigate to="/login" replace />
  return <AuthLayout>
    <div className="auth-flow__body">
      <h2>Preparando seu ambiente</h2><p>Estamos carregando as informações e permissões do seu perfil.</p>
      <AuthLoadingState />
      <p className="auth-flow__security-note">Conexão segura • Não feche esta janela</p>
    </div>
  </AuthLayout>
}
