import cardWaves from '../../../assets/auth/logo-waves-card.svg'
import heroWaves from '../../../assets/auth/logo-waves-hero.svg'

type AuthBrandProps = { variant: 'card' | 'hero' }

export function AuthBrand({ variant }: AuthBrandProps) {
  return (
    <div className={`auth-brand auth-brand--${variant}`} aria-label="Proa">
      <img src={variant === 'card' ? cardWaves : heroWaves} alt="" width={variant === 'card' ? 140 : 110} height={variant === 'card' ? 52 : 44} />
      <span aria-hidden="true">Proa</span>
    </div>
  )
}
