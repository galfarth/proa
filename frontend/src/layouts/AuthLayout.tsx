import type { ReactNode } from 'react'
import { AuthHero } from '../features/auth/components/AuthHero'
import { AuthBrand } from '../features/auth/components/AuthBrand'
import '../features/auth/auth.css'

type AuthLayoutProps = { children: ReactNode }

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="auth-layout">
      <AuthHero />
      <main className="auth-panel" aria-labelledby="auth-title">
        <section className="auth-card">
          <header className="auth-card__header">
            <h1 id="auth-title" className="sr-only">Acessar o Proa</h1>
            <AuthBrand variant="card" />
            <p>Sistema de Gestão de Fretes</p>
          </header>
          {children}
        </section>
      </main>
    </div>
  )
}
