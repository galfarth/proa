import photo from '../../../assets/auth/port-ship.webp'
import curve from '../../../assets/auth/bottom-curve.svg'
import centralize from '../../../assets/auth/centralize.svg'
import contract from '../../../assets/auth/contract.svg'
import audit from '../../../assets/auth/audit.svg'
import predict from '../../../assets/auth/predict.svg'
import { AuthBrand } from './AuthBrand'
import type { ReactNode } from 'react'

const benefits = [
  { icon: centralize, title: 'Centralize', description: 'todas as operações' },
  { icon: contract, title: 'Contrate', description: 'com inteligência' },
  { icon: audit, title: 'Audite', description: 'com segurança' },
  { icon: predict, title: 'Antecipe', description: 'com previsibilidade' },
]

type AuthHeroProps = { children?: ReactNode; background?: ReactNode; className?: string }

export function AuthHero({ children, background, className = '' }: AuthHeroProps) {
  return (
    <section className={`auth-hero ${className}`} aria-label="Conheça o Proa">
      <div className="auth-hero__background" aria-hidden="true">
        {background ?? <img className="auth-hero__photo" src={photo} alt="" fetchPriority="high" />}
      </div>
      {children ?? <>
      <div className="auth-hero__copy">
        <AuthBrand variant="hero" />
        <h2>Inteligência em fretes<br />para mover o que importa.</h2>
        <p>Centralize, contrate, audite e antecipe seus<br className="auth-hero__desktop-break" /> fretes em um só lugar.</p>
      </div>
      <ul className="auth-hero__benefits">
        {benefits.map(benefit => (
          <li key={benefit.title}>
            <img src={benefit.icon} alt="" width="32" height="32" />
            <strong>{benefit.title}</strong>
            <span>{benefit.description}</span>
          </li>
        ))}
      </ul>
      <img className="auth-hero__curve" src={curve} alt="" aria-hidden="true" />
      </>}
    </section>
  )
}
