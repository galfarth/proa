import type { ReactNode } from 'react'
import { AuthLayout } from '../../../layouts/AuthLayout'
import { AuthFlowHero } from './AuthFlowHero'
import dot from '../../../assets/auth/flow/access-dot.svg'
import '../auth-flow.css'

type AuthFlowLayoutProps = {
  children: ReactNode
  appearance?: 'photo' | 'editorial'
  className?: string
  requiredNote?: string
  demoHint?: string
  demonstration?: boolean
}

export function AuthFlowLayout({ children, appearance = 'photo', className = '', requiredNote, demoHint, demonstration = true }: AuthFlowLayoutProps) {
  return <AuthLayout
    className={`auth-flow ${className}`}
    hero={<AuthFlowHero appearance={appearance} />}
    header={<div className="auth-access-pill"><img src={dot} width="7" height="7" alt="" /><span>PROA • ACESSO</span></div>}
    footer={<div className="auth-flow__footer">
      {requiredNote && <p className="auth-flow__required">{requiredNote}</p>}
      {demonstration && <p className="auth-flow__demo">Demonstração local — nenhum e-mail enviado, senha salva ou conta criada.</p>}
      {demoHint && <p className="auth-flow__demo">{demoHint}</p>}
    </div>}
  >{children}</AuthLayout>
}
