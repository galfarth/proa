import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { PasswordInput } from '../../../components/forms/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { apiRequest } from '../../../services/api'
import { supabase } from '../../../services/supabase'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { validatePassword } from '../validation'

export function FirstAccessPage() {
  const [invitation] = useState(() => new URLSearchParams(location.search).get('invitation_id'))
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const started = useRef(false)
  const navigate = useNavigate()
  useEffect(() => {
    if (started.current) return
    started.current = true
    const hash = new URLSearchParams(location.hash.slice(1))
    const access = hash.get('access_token'), refresh = hash.get('refresh_token')
    // Remove credentials immediately, including from the browser history entry.
    history.replaceState(null, '', location.pathname + location.search)
    async function prepare() {
      if (!supabase || !invitation || hash.has('error')) throw new Error('invalid')
      if (access && refresh) {
        const result = await supabase.auth.setSession({ access_token: access, refresh_token: refresh })
        if (result.error) throw result.error
      }
      const result = await supabase.auth.getUser()
      if (result.error || !result.data.user) throw new Error('invalid')
      await apiRequest(`/auth/invitations/${encodeURIComponent(invitation)}`)
      setReady(true)
    }
    void prepare().catch(() => setError('Abra o link de convite recebido por e-mail. Se expirou, solicite outro ao administrador.'))
  }, [invitation])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validatePassword(password)
    if (validation || password !== confirmation) { setError(validation || 'As senhas devem ser iguais.'); return }
    if (!ready || !supabase || !invitation) return
    setBusy(true); setError('')
    try {
      const result = await supabase.auth.updateUser({ password })
      if (result.error) throw result.error
      await apiRequest(`/auth/invitations/${encodeURIComponent(invitation)}/accept`, { method: 'POST' })
      setPassword(''); setConfirmation('')
      await supabase.auth.signOut({ scope: 'local' })
      navigate('/activation-complete', { replace: true, state: { invitationAccepted: true } })
    } catch { setError('Não foi possível ativar a conta. Confira o convite e a política de senha ou contate o administrador.') }
    finally { setBusy(false) }
  }
  return <AuthFlowLayout demonstration={false} appearance="editorial" requiredNote="* Campos obrigatórios">
    <div className="auth-flow__body">
      <AuthStepHeader title="Primeiro acesso" description="Confirme seu convite e defina uma senha. O acesso à empresa foi definido pelo administrador." />
      <form className="auth-flow__form" onSubmit={submit}>
        {error && <p role="alert">{error}</p>}
        <PasswordInput id="invitation-password" name="password" label="Nova senha *" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
        <PasswordInput id="invitation-confirmation" name="confirmation" label="Confirmar senha *" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} />
        <Button type="submit" disabled={!ready || busy}>{busy ? 'Ativando conta…' : 'Ativar conta'}</Button>
        <Link className="auth-flow__back" to="/login">← Voltar ao login</Link>
      </form>
    </div>
  </AuthFlowLayout>
}
