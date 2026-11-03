import { AuthHero } from './AuthHero'
import { AuthBrand } from './AuthBrand'
import background from '../../../assets/auth/flow/port-background.png'
import photo from '../../../assets/auth/port-ship.webp'
import dot from '../../../assets/auth/flow/benefit-dot.svg'

export function AuthFlowHero({ appearance }: { appearance: 'photo' | 'editorial' }) {
  return (
    <AuthHero className={`auth-flow-hero auth-flow-hero--${appearance}`} background={
      <>
        <div className="auth-flow-hero__legacy"><img src={background} alt="" fetchPriority="high" /></div>
        {appearance === 'photo' && <div className="auth-flow-hero__photo"><img src={photo} alt="" fetchPriority="high" /></div>}
      </>
    }>
      {appearance === 'editorial' ? <div className="auth-flow-hero__content">
        <AuthBrand variant="wordmark" />
        <p className="auth-flow-hero__tagline">LOGÍSTICA  •  DADOS  •  INTELIGÊNCIA</p>
        <h2>Fretes sob controle.<br />Decisões com inteligência.</h2>
        <p className="auth-flow-hero__description">Da demanda à auditoria, centralize operações, compare cenários e antecipe riscos em uma única plataforma.</p>
        <ul>
          {['Operação centralizada em uma visão única', 'Análise preditiva para apoiar negociações', 'Auditoria e rastreabilidade ponta a ponta'].map(text => <li key={text}><img src={dot} alt="" width="8" height="8" />{text}</li>)}
        </ul>
      </div> : <></>}
    </AuthHero>
  )
}
