import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { TextField } from '../../../components/forms/TextField'
import { Button } from '../../../components/ui/Button'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { useAuthFlow } from '../hooks/useAuthFlow'
import { validateEmail } from '../validation'

export function ForgotPasswordPage() {
  const { recoveryEmail, setRecoveryEmail } = useAuthFlow()
  const [email, setEmail] = useState(recoveryEmail)
  const [error, setError] = useState<string>()
  const navigate = useNavigate()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validateEmail(email)
    setError(message)
    if (message) { document.getElementById('recovery-email')?.focus(); return }
    setRecoveryEmail(email.trim())
    navigate('/verify-code')
  }
  return <AuthFlowLayout className="auth-flow--recovery" requiredNote="* Campo obrigatório">
    <div className="auth-flow__body">
      <AuthStepHeader title="Recuperar acesso" description="Informe o e-mail vinculado à sua conta. Enviaremos um código de validação para continuar." />
      <form className="auth-flow__form" onSubmit={submit} noValidate>
        <TextField id="recovery-email" name="email" label="E-mail *" type="email" autoComplete="email" required
          placeholder="gabriel@empresa.com" helper="Enviaremos o código para este endereço" error={error}
          value={email} onChange={event => { setEmail(event.target.value); setError(undefined) }} />
        <Button type="submit">Enviar código</Button>
        <Link className="auth-flow__back" to="/login" onClick={() => setRecoveryEmail('')}>← Voltar ao login</Link>
      </form>
    </div>
  </AuthFlowLayout>
}
