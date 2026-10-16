import { Navigate, useNavigate } from 'react-router'
import { AuthLayout } from '../../../layouts/AuthLayout'
import { LoginForm } from '../components/LoginForm'
import { useAuth } from '../hooks/useAuth'
import { profileRoutes } from '../types'

export function LoginPage() {
  const navigate = useNavigate()
  const { status, profile, error, signIn, canRetryProfile, retryProfile } = useAuth()
  if (status === 'loading') return <Navigate to="/auth/loading" replace />
  if (status === 'authenticated' && profile) return <Navigate to={profileRoutes[profile.profile_type]} replace />
  return <AuthLayout><LoginForm onSubmit={signIn} onRecover={() => navigate('/forgot-password')} notice={error ?? ''} onRetryProfile={canRetryProfile ? retryProfile : undefined} /></AuthLayout>
}
