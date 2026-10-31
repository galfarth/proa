import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { TextField } from '../../../components/forms/TextField'
import { Button } from '../../../components/ui/Button'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { useAuthFlow } from '../hooks/useAuthFlow'
import { validateEmail } from '../validation'
import { recoveryError, requestPasswordRecovery } from '../../../services/passwordRecovery'

export function ForgotPasswordPage() {
  const { recoveryEmail, setRecoveryEmail } = useAuthFlow()
  const [email, setEmail] = useState(recoveryEmail)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validateEmail(email)
    setError(message)
    if (message) { document.getElementById('recovery-email')?.focus(); return }
    if (busy) return
    setBusy(true)
    try {
      await requestPasswordRecovery(email)
      setRecoveryEmail(email.trim())
      navigate('/verify-code')
    } catch (failure) { setError(recoveryError(failure)) }
    finally { setBusy(false) }
  }
  return <AuthFlowLayout demonstration={false} className="auth-flow--recovery" requiredNote="* Campo obrigatório">
    <div className="auth-flow__body">
      <AuthStepHeader title="Recuperar acesso" description="Informe o e-mail vinculado à sua conta para receber as instruções de recuperação." />
      <form className="auth-flow__form" onSubmit={submit} noValidate>
        <TextField id="recovery-email" name="email" label="E-mail *" type="email" autoComplete="email" required
          placeholder="gabriel@empresa.com" helper="As instruções serão enviadas se houver uma conta com este e-mail." error={error}
          value={email} onChange={event => { setEmail(event.target.value); setError(undefined) }} />
        <Button type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar código'}</Button>
        <Link className="auth-flow__back" to="/login" onClick={() => setRecoveryEmail('')}>← Voltar ao login</Link>
      </form>
    </div>
  </AuthFlowLayout>
}
