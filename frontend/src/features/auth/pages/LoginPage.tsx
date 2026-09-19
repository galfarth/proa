import { AuthLayout } from '../../../layouts/AuthLayout'
import { LoginForm } from '../components/LoginForm'
import type { LoginAction } from '../components/LoginForm'

// Replace each action with its approved flow when the next auth stages are built.
const pendingActions: Record<LoginAction, string> = {
  'sign-in': 'O acesso à conta ainda não está disponível.',
  'recover-password': 'A recuperação de senha ainda não está disponível.',
  'carrier-access': 'O acesso para transportadoras ainda não está disponível.',
}

export function LoginPage() {
  return <AuthLayout><LoginForm onAction={action => pendingActions[action]} /></AuthLayout>
}
