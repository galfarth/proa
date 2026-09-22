import { Navigate } from 'react-router'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { AuthLoadingState } from '../components/AuthLoadingState'
import { useAuth } from '../hooks/useAuth'
import { profileRoutes } from '../types'

export function AuthLoadingPage() {
  const { status, profile } = useAuth()
  if (status === 'authenticated' && profile) return <Navigate to={profileRoutes[profile.profile_type]} replace />
  if (status !== 'loading') return <Navigate to="/login" replace />
  return <AuthFlowLayout appearance="editorial" className="auth-flow--state auth-flow--loading" demonstration={false}>
    <div className="auth-flow__body">
      <AuthStepHeader title="Preparando seu ambiente" description="Estamos carregando as informações e permissões do seu perfil." />
      <AuthLoadingState />
      <p className="auth-flow__security-note">Conexão segura • Não feche esta janela</p>
    </div>
  </AuthFlowLayout>
}
