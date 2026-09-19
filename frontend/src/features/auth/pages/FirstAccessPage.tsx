import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { TextField } from '../../../components/forms/TextField'
import { Button } from '../../../components/ui/Button'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { formatCpf } from '../validation'

export function FirstAccessPage() {
  const [invitation, setInvitation] = useState('')
  const [cpf, setCpf] = useState('')
  const [errors, setErrors] = useState<{ invitation?: string; cpf?: string }>({})
  const navigate = useNavigate()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invitationError = invitation.trim() ? undefined : 'Informe o código do convite.'
    const cpfError = cpf.replace(/\D/g, '').length === 11 ? undefined : 'Informe os 11 dígitos do CPF.'
    setErrors({ invitation: invitationError, cpf: cpfError })
    if (invitationError || cpfError) {
      document.getElementById(invitationError ? 'invitation' : 'cpf')?.focus()
      return
    }
    // Format validation only; no identity or company affiliation is asserted.
    setInvitation(''); setCpf('')
    navigate('/activation-complete')
  }
  return <AuthFlowLayout appearance="editorial" requiredNote="* Campos obrigatórios">
    <div className="auth-flow__body">
      <AuthStepHeader title="Primeiro acesso" description="Valide seu convite para ativar a conta e continuar a configuração de acesso." />
      <form className="auth-flow__form" onSubmit={submit} noValidate>
        <TextField id="invitation" name="invitation" label="Código do convite *" required autoComplete="off" placeholder="PROA-2026-8F3K"
          helper="Código recebido no convite da empresa" error={errors.invitation} value={invitation}
          onChange={event => { setInvitation(event.target.value); setErrors(current => ({ ...current, invitation: undefined })) }} />
        <TextField id="cpf" name="cpf" label="CPF *" inputMode="numeric" required autoComplete="off" placeholder="000.000.000-00"
          helper="Usado apenas para validar o vínculo do convite" error={errors.cpf} value={cpf}
          onChange={event => { setCpf(formatCpf(event.target.value)); setErrors(current => ({ ...current, cpf: undefined })) }} />
        <Button type="submit">Validar convite</Button>
        <Link className="auth-flow__back" to="/login">← Voltar ao login</Link>
      </form>
    </div>
  </AuthFlowLayout>
}
