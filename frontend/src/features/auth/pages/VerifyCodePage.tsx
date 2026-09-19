import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { CodeInput } from '../components/CodeInput'
import { useAuthFlow } from '../hooks/useAuthFlow'

export function VerifyCodePage() {
  const { recoveryEmail } = useAuthFlow()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [error, setError] = useState<string>()
  const [remaining, setRemaining] = useState(48)
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  useEffect(() => {
    if (remaining === 0) return
    const timer = window.setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [remaining])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!digits.every(digit => /^\d$/.test(digit))) {
      setError('Preencha os 6 dígitos do código.')
      event.currentTarget.querySelector<HTMLInputElement>('input[value=""]')?.focus()
      return
    }
    // Any six digits advance this local demonstration. No verification request.
    setDigits(Array(6).fill(''))
    navigate('/reset-password')
  }
  return <AuthFlowLayout className="auth-flow--code" requiredNote="* Campo obrigatório" demoHint="Para testar, preencha qualquer código de 6 dígitos.">
    <div className="auth-flow__body">
      <AuthStepHeader title="Código de validação" description={`Digite o código de 6 dígitos enviado para ${recoveryEmail || 'seu e-mail'}.`} />
      <form className="auth-flow__form" onSubmit={submit} noValidate>
        <CodeInput digits={digits} onChange={value => { setDigits(value); setError(undefined) }} error={error} />
        <Button type="submit">Validar código</Button>
        <button type="button" className="auth-flow__resend" disabled={remaining > 0} onClick={() => {
          setDigits(Array(6).fill('')); setError(undefined); setRemaining(48)
          setNotice('Reenvio simulado. Nenhum e-mail foi enviado.')
        }}>{remaining > 0 ? `Não recebeu? Reenviar código em 00:${String(remaining).padStart(2, '0')}` : 'Não recebeu? Reenviar código'}</button>
        <Link className="auth-flow__back" to="/forgot-password">← Voltar</Link>
        <p className="auth-flow__status" role="status">{notice}</p>
      </form>
    </div>
  </AuthFlowLayout>
}
