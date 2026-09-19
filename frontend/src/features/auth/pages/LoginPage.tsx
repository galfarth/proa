import { useNavigate } from 'react-router'
import { AuthLayout } from '../../../layouts/AuthLayout'
import { LoginForm } from '../components/LoginForm'
import type { LoginAction } from '../components/LoginForm'
import { useAuthFlow } from '../hooks/useAuthFlow'

export function LoginPage() {
  const navigate = useNavigate()
  const { loginNotice, setLoginNotice } = useAuthFlow()
  function handleAction(action: LoginAction): string {
    if (action === 'recover-password') {
      setLoginNotice(''); navigate('/forgot-password'); return ''
    }
    if (action === 'sign-in') {
      setLoginNotice(''); navigate('/auth/loading'); return ''
    }
    return 'O acesso para transportadoras ainda não está disponível.'
  }
  return <AuthLayout><LoginForm onAction={handleAction} initialNotice={loginNotice} /></AuthLayout>
}
