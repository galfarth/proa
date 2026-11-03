import { Navigate, Outlet, useLocation } from 'react-router'
import { Suspense } from 'react'
import { Loading } from '../../../components/feedback/Loading'
import { useAuth } from '../hooks/useAuth'
import { profileRoutes } from '../types'
import type { ProfileType } from '../types'

export function ProtectedRoute({ profileType }: { profileType: ProfileType }) {
  const location = useLocation()
  const { status, profile } = useAuth()
  if (status === 'loading') return <Navigate to="/auth/loading" replace state={{ returnTo: location.pathname + location.search }} />
  if (status !== 'authenticated' || !profile) return <Navigate to="/login" replace />
  if (profile.profile_type !== profileType) return <Navigate to={profileRoutes[profile.profile_type]} replace />
  return <Suspense fallback={<Loading title="Abrindo seu ambiente" />}><Outlet /></Suspense>
}
