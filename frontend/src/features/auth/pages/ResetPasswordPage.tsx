import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { PasswordInput } from '../../../components/forms/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { useAuthFlow } from '../hooks/useAuthFlow'
import { validatePassword } from '../validation'
import { preparePasswordRecovery, recoveryError, saveRecoveredPassword } from '../../../services/passwordRecovery'

export function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirmation?: string }>({})
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const started = useRef(false)
  const { setRecoveryEmail } = useAuthFlow()
  const navigate = useNavigate()
  useEffect(() => {
    if (started.current) return
    started.current = true
    void preparePasswordRecovery().then(valid => {
      setReady(valid)
      if (!valid) setError('Valide o código de recuperação ou abra um novo link recebido por e-mail.')
    }).catch(failure => setError(recoveryError(failure)))
  }, [])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const passwordError = validatePassword(password)
    const confirmationError = !confirmation ? 'Confirme a nova senha.' : password !== confirmation ? 'As senhas devem ser iguais.' : undefined
    setErrors({ password: passwordError, confirmation: confirmationError })
    if (passwordError || confirmationError) {
      document.getElementById(passwordError ? 'new-password' : 'confirm-password')?.focus()
      return
    }
    if (!ready || busy) return
    setBusy(true); setError('')
    try {
      await saveRecoveredPassword(password)
      setPassword(''); setConfirmation(''); setRecoveryEmail('')
      navigate('/password-changed', { replace: true, state: { recoveryUpdated: true } })
    } catch (failure) { setError(recoveryError(failure)) }
    finally { setBusy(false) }
  }
  return <AuthFlowLayout demonstration={false} requiredNote="* Campos obrigatórios">
    <div className="auth-flow__body">
      <AuthStepHeader title="Redefinir senha" description="Crie uma nova senha para sua conta. Use pelo menos 8 caracteres, combinando letras e números." />
      <form className="auth-flow__form" onSubmit={submit} noValidate>
        {error && <p className="auth-flow__error" role="alert">{error}</p>}
        <PasswordInput id="new-password" name="new-password" label="Nova senha *" showToggle={false} showIcon={false} autoComplete="new-password" required minLength={8}
          placeholder="••••••••••" helper="Mínimo 8 caracteres • letras e números" error={errors.password} value={password}
          onChange={event => { setPassword(event.target.value); setErrors(current => ({ ...current, password: undefined })) }} />
        <PasswordInput id="confirm-password" name="confirm-password" label="Confirmar senha *" showToggle={false} showIcon={false} autoComplete="new-password" required
          placeholder="••••••••••" helper="Repita exatamente a nova senha" error={errors.confirmation} value={confirmation}
          onChange={event => { setConfirmation(event.target.value); setErrors(current => ({ ...current, confirmation: undefined })) }} />
        <Button type="submit" disabled={!ready || busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</Button>
        <Link className="auth-flow__back" to="/verify-code">← Voltar</Link>
      </form>
    </div>
  </AuthFlowLayout>
}
