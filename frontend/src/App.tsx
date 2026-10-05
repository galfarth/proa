import { SafetyProvider } from './features/safety/SafetyProvider'
import { RouterProvider } from 'react-router/dom'
import { router } from './routes'
import { useAuth } from './features/auth/hooks/useAuth'
import { AppQueryProvider } from './services/query'
import { OrganizationProvider } from './features/organization/OrganizationProvider'
export default function App() {
  const { profile } = useAuth()
  return <AppQueryProvider key={profile?.id ?? 'anonymous'}><SafetyProvider><OrganizationProvider><RouterProvider router={router} /></OrganizationProvider></SafetyProvider></AppQueryProvider>
}
