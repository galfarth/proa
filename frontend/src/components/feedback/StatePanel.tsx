import successIcon from '../../assets/auth/flow/success.svg'
import loadingIcon from '../../assets/auth/flow/loading.svg'
import './StatePanel.css'

type StatePanelProps = { type: 'success' | 'loading'; title: string; message: string }

export function StatePanel({ type, title, message }: StatePanelProps) {
  return <section className={`state-panel state-panel--${type}`} role="status" aria-live="polite" aria-busy={type === 'loading'}>
    <div className="state-panel__icon"><img src={type === 'success' ? successIcon : loadingIcon} alt="" width="24" height="24" /></div>
    <h2>{title}</h2>
    <p>{message}</p>
  </section>
}
