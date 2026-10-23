import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '../../../components/ui/Button'
import { TextField } from '../../../components/forms/TextField'
import { PasswordInput } from '../../../components/forms/PasswordInput'
import emailIcon from '../../../assets/auth/email.svg'
import truckIcon from '../../../assets/auth/truck.svg'
import secureIcon from '../../../assets/auth/secure.svg'

type LoginFormProps = {
  onSubmit: (email: string, password: string, remember: boolean) => Promise<void>
  onRecover: () => void
  notice: string
  onRetryProfile?: () => void
}

export function LoginForm({ onSubmit, onRecover, notice, onRetryProfile }: LoginFormProps) {
  const [rememberMe, setRememberMe] = useState(false)
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL?.trim() || 'gabrielschroederalfarth@gmail.com'

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email') ?? '')
    const password = String(data.get('password') ?? '')
    form.reset()
    void onSubmit(email, password, rememberMe)
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <TextField id="email" name="email" label="E-mail" icon={emailIcon} type="email" autoComplete="username" placeholder="seu@email.com" required spellCheck={false} autoCapitalize="none" />
      <PasswordInput id="password" name="password" label="Senha" autoComplete="current-password" placeholder="Digite sua senha" required />
      <div className="login-form__options">
        <label className="login-form__remember">
          <input type="checkbox" name="rememberMe" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} />
          <span>Lembrar de mim</span>
        </label>
        <button className="login-form__forgot" type="button" onClick={onRecover}>Esqueci minha senha</button>
      </div>
      <Button type="submit" className="login-form__submit">
        Entrar<span className="login-form__arrow" aria-hidden="true">→</span>
      </Button>
      <div className="login-form__divider" aria-hidden="true"><span />ou<span /></div>
      <Button variant="outline" className="login-form__carrier" onClick={event => event.currentTarget.form?.requestSubmit()}>
        <img src={truckIcon} width="22" height="22" alt="" />
        <span>Acessar como transportadora</span>
      </Button>
      <p className="login-form__contact">Não tem uma conta? <a href={`mailto:${encodeURIComponent(contactEmail)}?subject=${encodeURIComponent('Solicitação de acesso ao PROA')}`}>Contate-nos</a></p>
      {onRetryProfile && <Button type="button" variant="outline" onClick={onRetryProfile}>Tentar consultar perfil novamente</Button>}
      <div className="login-form__notice" role="status" aria-live="polite" aria-atomic="true">{notice}</div>
      <footer className="login-form__security">
        <p><img src={secureIcon} alt="" width="22" height="22" /><span>Acesso seguro e criptografado</span></p>
        <p>Seus dados estão protegidos com tecnologia de ponta.</p>
      </footer>
    </form>
  )
}
