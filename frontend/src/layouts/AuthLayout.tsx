import type { ReactNode } from 'react'
import { AuthHero } from '../features/auth/components/AuthHero'
import { AuthBrand } from '../features/auth/components/AuthBrand'
import '../features/auth/auth.css'

type AuthLayoutProps = {
  children: ReactNode
  hero?: ReactNode
  header?: ReactNode
  footer?: ReactNode
  className?: string
}

const loginHeader = (
  <header className="auth-card__header">
    <h1 id="auth-title" className="sr-only">Acessar o Proa</h1>
    <AuthBrand variant="card" />
    <p>Sistema de Gestão de Fretes</p>
  </header>
)

export function AuthLayout({ children, hero = <AuthHero />, header = loginHeader, footer, className = '' }: AuthLayoutProps) {
  return (
    <div className={`auth-layout ${className}`}>
      {hero}
      <main className="auth-panel" aria-labelledby="auth-title">
        <section className="auth-card">
          {header}
          {children}
        </section>
        {footer}
      </main>
    </div>
  )
}
