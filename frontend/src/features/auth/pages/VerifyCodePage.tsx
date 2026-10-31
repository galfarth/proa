import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { CodeInput } from '../components/CodeInput'
import { useAuthFlow } from '../hooks/useAuthFlow'
import { recoveryError, requestPasswordRecovery, verifyRecoveryCode } from '../../../services/passwordRecovery'

export function VerifyCodePage() {
  const { recoveryEmail } = useAuthFlow()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [error, setError] = useState<string>()
  const [remaining, setRemaining] = useState(48)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  useEffect(() => {
    if (remaining === 0) return
    const timer = window.setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [remaining])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!digits.every(digit => /^\d$/.test(digit))) {
      setError('Preencha os 6 dígitos do código.')
      event.currentTarget.querySelector<HTMLInputElement>('input[value=""]')?.focus()
      return
    }
    if (!recoveryEmail) { setError('Inicie a recuperação informando o e-mail da sua conta.'); return }
    if (busy) return
    setBusy(true); setError(undefined)
    try {
      await verifyRecoveryCode(recoveryEmail, digits.join(''))
      setDigits(Array(6).fill(''))
      navigate('/reset-password')
    } catch (failure) { setError(recoveryError(failure)) }
    finally { setBusy(false) }
  }
  async function resend() {
    if (!recoveryEmail || busy) return
    setBusy(true); setNotice(''); setError(undefined)
    try {
      await requestPasswordRecovery(recoveryEmail)
      setDigits(Array(6).fill('')); setRemaining(48)
      setNotice('Se houver uma conta com esse e-mail, novas instruções de recuperação serão enviadas.')
    } catch (failure) { setError(recoveryError(failure)) }
    finally { setBusy(false) }
  }
  return <AuthFlowLayout demonstration={false} className="auth-flow--code" requiredNote="* Campo obrigatório">
    <div className="auth-flow__body">
      <AuthStepHeader title="Código de validação" description={recoveryEmail ? `Se houver uma conta com ${recoveryEmail}, você receberá instruções. Abra o link recebido ou digite o código de 6 dígitos, se ele constar no e-mail.` : 'Inicie a recuperação informando o e-mail da sua conta.'} />
      <form className="auth-flow__form" onSubmit={submit} noValidate>
        <CodeInput digits={digits} onChange={value => { setDigits(value); setError(undefined) }} error={error} />
        <Button type="submit" disabled={busy}>{busy ? 'Validando…' : 'Validar código'}</Button>
        <button type="button" className="auth-flow__resend" disabled={remaining > 0 || busy || !recoveryEmail} onClick={() => { void resend() }}>{remaining > 0 ? `Não recebeu? Reenviar código em 00:${String(remaining).padStart(2, '0')}` : 'Não recebeu? Reenviar código'}</button>
        <Link className="auth-flow__back" to="/forgot-password">← Voltar</Link>
        <p className="auth-flow__status" role="status">{notice}</p>
      </form>
    </div>
  </AuthFlowLayout>
}
